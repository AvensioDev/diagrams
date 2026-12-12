import type { HierarchyBounds, LayoutDirection, LayoutOptions } from './layout.js'
import type { DiagramPoint } from './point.js'

export interface DagLayoutOptions extends LayoutOptions {
  direction?: LayoutDirection
}

/**
 * Position each visible card one layer beyond its last predecessor. Parallel
 * connections count once. Edges to hidden cards have no effect on a view.
 * Throws before applying any positions if the visible subgraph has a cycle.
 */
export function layoutDag<T>(
  nodes: Iterable<T>, childrenOf: (node: T) => Iterable<T>, boundsOf: (node: T) => HierarchyBounds,
  options: DagLayoutOptions = {},
): Map<T, DiagramPoint> {
  const { direction = 'right', spacingX = 88, spacingY = 44 } = options
  const horizontal = direction === 'left' || direction === 'right'
  const reversed = direction === 'left' || direction === 'up'
  const mainSize = horizontal ? 'width' : 'height'
  const crossSize = horizontal ? 'height' : 'width'
  const crossGap = horizontal ? spacingY : spacingX
  const cards = new Map(Array.from(nodes, node => [node, {
    box: boundsOf(node), children: new Set<T>(), awaiting: 0, parentCenter: 0, parents: 0,
  }]))
  for (const [node, card] of cards) {
    for (const child of childrenOf(node)) {
      const target = cards.get(child)
      if (!target || card.children.has(child)) continue
      card.children.add(child)
      target.awaiting++
      target.parents++
    }
  }

  const positions = new Map<T, DiagramPoint>()
  let layer = [...cards.keys()].filter(node => !cards.get(node)!.awaiting)
  let main = 0
  while (layer.length) {
    // Shared children gravitate toward the average center of their parents.
    const center = (node: T) => {
      const card = cards.get(node)!
      return card.parentCenter / (card.parents || 1)
    }
    layer.sort((a, b) => center(a) - center(b))
    const next: T[] = []
    const extent = layer.reduce((sum, node) => sum + cards.get(node)!.box[crossSize] + crossGap, -crossGap)
    let cross = -extent / 2
    let widest = 0
    for (const node of layer) {
      const { box, children } = cards.get(node)!
      const origin = reversed ? -main - box[mainSize] : main
      const x = horizontal ? origin : cross
      const y = horizontal ? cross : origin
      positions.set(node, { x, y, z: box.z ?? 0 })
      for (const child of children) {
        const target = cards.get(child)!
        target.parentCenter += cross + box[crossSize] / 2
        if (--target.awaiting === 0) next.push(child)
      }
      widest = Math.max(widest, box[mainSize])
      cross += box[crossSize] + crossGap
    }
    main += widest + (horizontal ? spacingX : spacingY)
    layer = next
  }
  if (positions.size !== cards.size) throw new RangeError('DAG layout requires an acyclic graph')
  return positions
}
