import type { LayerGeometry } from './layered.js'
import type { LayoutDirection } from './layout.js'
import { sideAnchor, textWidth, type Anchor, type NodeBox } from './svg.js'

type Endpoint<T> = { vertex: T, box: NodeBox }
type Obstacle = { start: number, end: number, low: number, high: number }

/** Layer membership by vertex ID. Bounds are recomputed from the current card positions. */
export interface SavedRouting {
  direction: LayoutDirection
  gap: number
  layers: ReadonlyMap<string, number>
}

/** Separate outside tracks for shortcuts, returns and parallel edges in this view. */
export class LayerRoutes<T> {
  private readonly lanes = new Map<string, number>()
  private readonly obstacles: Obstacle[] = []
  private before = Infinity
  private after = -Infinity
  private center = 0

  constructor(readonly geometry: LayerGeometry<T> = { direction: 'right', layers: new Map(), gap: 88 }) {}

  static restore<T extends { uuid?: string }>({ direction, gap, layers }: SavedRouting, nodes: Iterable<T>) {
    const routing = new LayerRoutes<T>({ direction, gap, layers: new Map() })
    const bands = new Map<number, { index: number, start: number, end: number }>()
    for (const vertex of nodes) {
      const index = layers.get(vertex.uuid!)
      if (index === undefined) continue
      const band = bands.get(index) ?? { index, start: Infinity, end: -Infinity }
      bands.set(index, band)
      routing.geometry.layers.set(vertex, band)
    }
    return routing
  }

  /** A manually moved layer may have different boundaries along both axes. */
  updateBounds(nodes: Iterable<Endpoint<T>>) {
    const { direction, layers } = this.geometry
    const horizontal = direction === 'left' || direction === 'right'
    const reversed = direction === 'left' || direction === 'up'
    this.lanes.clear()
    this.obstacles.length = 0
    this.before = Infinity
    this.after = -Infinity
    for (const layer of layers.values()) {
      layer.start = Infinity
      layer.end = -Infinity
    }
    for (const { vertex, box } of nodes) {
      const cross = horizontal ? box.y : box.x
      const high = cross + (horizontal ? box.height : box.width)
      this.before = Math.min(this.before, cross)
      this.after = Math.max(this.after, high)
      const length = horizontal ? box.width : box.height
      const origin = horizontal ? box.x : box.y
      const main = reversed ? -origin - length : origin
      this.obstacles.push({ start: main, end: main + length, low: cross, high })
      const layer = layers.get(vertex)
      if (!layer) continue
      layer.start = Math.min(layer.start, main)
      layer.end = Math.max(layer.end, main + length)
    }
    this.obstacles.sort((a, b) => a.start - b.start)
    this.center = (this.before + this.after) / 2
  }

  /** Cards added after layout have no rank. Check the corridor between
   * their pins without moving any cards or rerunning the layout. */
  private clearance(start: number, end: number, low: number, high: number) {
    let left = 0, right = this.obstacles.length
    while (left < right) {
      const index = (left + right) >>> 1
      if (this.obstacles[index].start <= start) left = index + 1
      else right = index
    }
    let space = Infinity
    for (let i = left; i < this.obstacles.length; i++) {
      const card = this.obstacles[i]
      if (card.start >= end) break
      if (card.low > high || card.high < low || card.end >= end) continue
      space = Math.min(space, card.start - start, end - card.end)
    }
    return space
  }

  private lane(id: string, side: 'before' | 'after', radius: number) {
    const assigned = this.lanes.get(id)
    if (assigned !== undefined) return assigned
    const sign = side === 'before' ? -1 : 1
    const lane = this[side] + sign * (radius + 16)
    this[side] = lane + sign * radius
    this.lanes.set(id, lane)
    return lane
  }

  route(id: string, from: Endpoint<T>, to: Endpoint<T>, label: string, hasAction: boolean,
    ports?: { from: Anchor, to: Anchor }) {
    const { direction, layers, gap } = this.geometry
    const first = layers.get(from.vertex)
    const last = layers.get(to.vertex)
    const adjacent = !first || !last || last.index === first.index + 1
    if (adjacent && !ports) return
    const a = ports?.from ?? sideAnchor(from.box, direction, 'output')
    const b = ports?.to ?? sideAnchor(to.box, direction, 'input')
    const horizontal = direction === 'right' || direction === 'left'
    const sign = direction === 'left' || direction === 'up' ? -1 : 1
    const main = horizontal ? 'x' : 'y'
    const cross = horizontal ? 'y' : 'x'
    // A card can cross its neighbour during a drag. A direct cubic would
    // run through both cards because named pins cannot swap sides.
    const sourceEnd = adjacent ? sign * a[main] : first.end
    const targetStart = adjacent ? sign * b[main] : last.start
    const back = targetStart <= sourceEnd || (!adjacent && last.index <= first.index)
    const space = adjacent && !back
      ? this.clearance(sourceEnd, targetStart, Math.min(a[cross], b[cross]), Math.max(a[cross], b[cross]))
      : gap
    if (space === Infinity) return
    const side = (a[cross] + b[cross]) / 2 - this.center
    const radius = horizontal ? (hasAction ? 32 : 20) : Math.max(20, textWidth(label) / 2)
    const lane = this.lane(id, side < 0 || (side === 0 && back) ? 'before' : 'after', radius)
    const point = (main: number, offset: number) => horizontal
      ? `${sign * main} ${offset}` : `${offset} ${sign * main}`
    const center = sign * (sourceEnd + targetStart) / 2
    const x = horizontal ? center : lane
    const y = horizontal ? lane : center
    const initial = `M ${a.x} ${a.y} L ${point(sourceEnd, a[cross])}`
    if (!back) {
      // Leave and re-enter in the layer gaps, clear of the intermediate cards.
      const span = Math.min(gap, space, (targetStart - sourceEnd) / 2)
      const exit = sourceEnd + span / 2
      const entry = targetStart - span / 2
      const lead = Math.min(ports ? 17 : 9, span / 3)
      const d = [
        initial,
        `C ${point(exit, a[cross])}, ${point(exit, lane)}, ${point(sourceEnd + span, lane)}`,
        `L ${point(targetStart - span, lane)}`,
        `C ${point(entry, lane)}, ${point(entry, b[cross])}, ${point(targetStart - lead, b[cross])}`,
        `L ${b.x} ${b.y}`,
      ].join(' ')
      return { d, x, y }
    }

    // Both turns are outside the endpoint layers, including for self-loops.
    // The final segment always approaches the original input in the flow direction.
    // Opposing turns in the same gap need distinct tracks on either side of its middle.
    const reach = Math.min(40, Math.max(0, gap * 0.4))
    const exit = sourceEnd + reach
    const entry = targetStart - reach
    const turn = Math.min(16, reach * 0.45)
    const bend = Math.sign(lane - this.center) * turn
    const d = [
      initial,
      `L ${point(exit - turn, a[cross])} Q ${point(exit, a[cross])} ${point(exit, a[cross] + bend)}`,
      `L ${point(exit, lane - bend)} Q ${point(exit, lane)} ${point(exit - turn, lane)}`,
      `L ${point(entry + turn, lane)} Q ${point(entry, lane)} ${point(entry, lane - bend)}`,
      `L ${point(entry, b[cross] + bend)} Q ${point(entry, b[cross])} ${point(entry + turn, b[cross])}`,
      `L ${b.x} ${b.y}`,
    ].join(' ')
    const min = Math.min(sign * exit, sign * entry)
    const max = Math.max(sign * exit, sign * entry)
    const bounds = horizontal
      ? { x: min, y: lane, width: max - min, height: 0 }
      : { x: lane, y: min, width: 0, height: max - min }
    return { d, x, y, bounds }
  }
}
