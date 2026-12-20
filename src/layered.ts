import type { HierarchyBounds, LayoutDirection, LayoutOptions } from './layout.js'
import type { DiagramPoint } from './point.js'

export interface DagLayoutOptions extends LayoutOptions {
  /** Direction of travel from outputs to inputs. Defaults to right. */
  direction?: LayoutDirection
}

/** Both layered layouts accept the same directions and spacing. */
export type LayeredLayoutOptions = DagLayoutOptions

/**
 * Arrange directed graphs, including cycles. Back edges and self-loops are
 * excluded only from the rank calculation. The supplied graph is never edited.
 */
export function layoutLayered<T>(
  nodes: Iterable<T>, childrenOf: (node: T) => Iterable<T>, boundsOf: (node: T) => HierarchyBounds,
  options: LayeredLayoutOptions = {},
): Map<T, DiagramPoint> {
  return planLayers(nodes, childrenOf, boundsOf, options, 'layered').positions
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
  return planLayers(nodes, childrenOf, boundsOf, options, 'dag').positions
}

interface Layer {
  index: number
  start: number
  end: number
}

/** Geometry for routing shortcuts and returns between layers. */
export interface LayerGeometry<T> {
  direction: LayoutDirection
  layers: Map<T, Layer>
  halfExtent: number
  gap: number
}

interface Card<T> {
  box: HierarchyBounds
  children: Set<T>
  awaiting: number
  parents: number
  parentCenter: number
}

/**
 * Start at real inputs before choosing an entry into a rootless component.
 * Only an edge to an active ancestor closes a cycle. Edges to completed
 * branches are still needed to rank joins and shortcuts.
 */
function omitBackEdges<T>(cards: Map<T, Card<T>>) {
  const visited = new Set<T>()
  const active = new Set<T>()
  const stack: { node: T, children: Iterator<T> }[] = []
  function enter(node: T) {
    visited.add(node)
    active.add(node)
    stack.push({ node, children: cards.get(node)!.children.values() })
  }
  function visit(root: T) {
    if (visited.has(root)) return
    enter(root)
    while (stack.length) {
      const current = stack[stack.length - 1]
      const child = current.children.next()
      if (child.done) {
        active.delete(current.node)
        stack.pop()
      } else if (active.has(child.value)) {
        cards.get(current.node)!.children.delete(child.value)
        cards.get(child.value)!.parents--
      } else if (!visited.has(child.value)) {
        enter(child.value)
      }
    }
  }
  for (const [node, card] of cards) if (!card.parents) visit(node)
  for (const node of cards.keys()) visit(node)
}

export function planLayers<T>(
  nodes: Iterable<T>, childrenOf: (node: T) => Iterable<T>, boundsOf: (node: T) => HierarchyBounds,
  options: LayeredLayoutOptions, mode: 'dag' | 'layered',
) {
  const { direction = 'right', spacingX = 88, spacingY = 44 } = options
  const horizontal = direction === 'left' || direction === 'right'
  const reversed = direction === 'left' || direction === 'up'
  const mainSize = horizontal ? 'width' : 'height'
  const crossSize = horizontal ? 'height' : 'width'
  const crossGap = horizontal ? spacingY : spacingX
  const cards = new Map<T, Card<T>>(Array.from(nodes, node => [node, {
    box: boundsOf(node), children: new Set<T>(), awaiting: 0, parentCenter: 0, parents: 0,
  }]))
  for (const [node, card] of cards) {
    for (const child of childrenOf(node)) {
      const target = cards.get(child)
      if (!target || card.children.has(child)) continue
      card.children.add(child)
      target.parents++
    }
  }

  if (mode === 'layered') omitBackEdges(cards)
  for (const card of cards.values()) card.awaiting = card.parents

  const positions = new Map<T, DiagramPoint>()
  const routing: LayerGeometry<T> = {
    direction, layers: new Map(), halfExtent: 0, gap: horizontal ? spacingX : spacingY,
  }
  let layer = [...cards.keys()].filter(node => !cards.get(node)!.awaiting)
  let index = 0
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
    const band = { index: index++, start: main, end: main }
    routing.halfExtent = Math.max(routing.halfExtent, extent / 2)
    let cross = -extent / 2
    for (const node of layer) {
      const { box, children } = cards.get(node)!
      const origin = reversed ? -main - box[mainSize] : main
      const x = horizontal ? origin : cross
      const y = horizontal ? cross : origin
      positions.set(node, { x, y, z: box.z ?? 0 })
      routing.layers.set(node, band)
      for (const child of children) {
        const target = cards.get(child)!
        target.parentCenter += cross + box[crossSize] / 2
        if (--target.awaiting === 0) next.push(child)
      }
      band.end = Math.max(band.end, main + box[mainSize])
      cross += box[crossSize] + crossGap
    }
    main = band.end + routing.gap
    layer = next
  }
  if (positions.size !== cards.size) throw new RangeError('DAG layout requires an acyclic graph')
  return { positions, routing }
}
