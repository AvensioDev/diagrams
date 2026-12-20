import type { HierarchyBounds, LayoutDirection, LayoutOptions } from './layout.js'
import type { DiagramPoint } from './point.js'
import { sideAnchor, textWidth, type Anchor, type NodeBox } from './svg.js'

export interface DagLayoutOptions extends LayoutOptions {
  /** Direction of travel from outputs to inputs. Defaults to right. */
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
  return planDag(nodes, childrenOf, boundsOf, options).positions
}

interface Layer {
  index: number
  start: number
  end: number
}

/** Geometry for routing long edges outside the intermediate layers. */
export interface DagRouting<T> {
  direction: LayoutDirection
  layers: Map<T, Layer>
  halfExtent: number
  gap: number
}

export function planDag<T>(
  nodes: Iterable<T>, childrenOf: (node: T) => Iterable<T>, boundsOf: (node: T) => HierarchyBounds,
  options: DagLayoutOptions,
) {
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
  const routing: DagRouting<T> = {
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

/** Leave and re-enter in the layer gaps so a shortcut never runs behind an intervening card. */
export function skipRoute<T>(
  routing: DagRouting<T>, from: { vertex: T, box: NodeBox }, to: { vertex: T, box: NodeBox },
  label: string, ports?: { from: Anchor, to: Anchor },
) {
  const { direction, layers, gap, halfExtent } = routing
  const first = layers.get(from.vertex)
  const last = layers.get(to.vertex)
  if (!first || !last || last.index <= first.index + 1) return

  const a = ports?.from ?? sideAnchor(from.box, direction, 'output')
  const b = ports?.to ?? sideAnchor(to.box, direction, 'input')
  const horizontal = direction === 'right' || direction === 'left'
  const sign = direction === 'left' || direction === 'up' ? -1 : 1
  const cross = horizontal ? 'y' : 'x'
  const clearance = horizontal ? 36 : Math.max(36, textWidth(label) / 2 + 16)
  const lane = (a[cross] + b[cross] < 0 ? -1 : 1) * (halfExtent + clearance)
  const point = (main: number, offset: number) => horizontal
    ? `${sign * main} ${offset}` : `${offset} ${sign * main}`
  const exit = first.end + gap / 2
  const entry = last.start - gap / 2
  const center = sign * (exit + entry) / 2
  const d = [
    `M ${a.x} ${a.y}`,
    // Narrower cards can end before their neighbors in the same layer.
    `L ${point(first.end, a[cross])}`,
    `C ${point(exit, a[cross])}, ${point(exit, lane)}, ${point(first.end + gap, lane)}`,
    `L ${point(last.start - gap, lane)}`,
    `C ${point(entry, lane)}, ${point(entry, b[cross])}, ${b.x} ${b.y}`,
  ].join(' ')
  return { d, x: horizontal ? center : lane, y: horizontal ? lane : center }
}
