import type { LayerGeometry } from './layered.js'
import { sideAnchor, textWidth, type Anchor, type NodeBox } from './svg.js'

type Endpoint<T> = { vertex: T, box: NodeBox }

/** Separate outside tracks for shortcuts, returns and parallel edges in this view. */
export class LayerRoutes<T> {
  private readonly lanes = new Map<string, number>()
  private before = 0
  private after = 0

  constructor(readonly geometry: LayerGeometry<T>) {}

  /** Reallocate tracks in edge order on a full draw. Single-card updates reuse them. */
  reset() {
    this.lanes.clear()
    this.before = this.after = 0
  }

  private lane(id: string, side: 'before' | 'after', radius: number) {
    const assigned = this.lanes.get(id)
    if (assigned !== undefined) return assigned
    const distance = this.geometry.halfExtent + this[side] + radius + 16
    const lane = side === 'before' ? -distance : distance
    this[side] += 2 * radius + 16
    this.lanes.set(id, lane)
    return lane
  }

  route(id: string, from: Endpoint<T>, to: Endpoint<T>, label: string, hasAction: boolean,
    ports?: { from: Anchor, to: Anchor }) {
    const { direction, layers, gap } = this.geometry
    const first = layers.get(from.vertex)
    const last = layers.get(to.vertex)
    if (!first || !last || last.index === first.index + 1) return

    const a = ports?.from ?? sideAnchor(from.box, direction, 'output')
    const b = ports?.to ?? sideAnchor(to.box, direction, 'input')
    const horizontal = direction === 'right' || direction === 'left'
    const sign = direction === 'left' || direction === 'up' ? -1 : 1
    const cross = horizontal ? 'y' : 'x'
    const back = last.index <= first.index
    const side = a[cross] + b[cross]
    const radius = horizontal ? (hasAction ? 32 : 20) : Math.max(20, textWidth(label) / 2)
    const lane = this.lane(id, side < 0 || (side === 0 && back) ? 'before' : 'after', radius)
    const point = (main: number, offset: number) => horizontal
      ? `${sign * main} ${offset}` : `${offset} ${sign * main}`
    const center = sign * (first.end + last.start) / 2
    const x = horizontal ? center : lane
    const y = horizontal ? lane : center
    const start = `M ${a.x} ${a.y} L ${point(first.end, a[cross])}`
    if (!back) {
      // Leave and re-enter in the layer gaps, clear of the intermediate cards.
      const exit = first.end + gap / 2
      const entry = last.start - gap / 2
      const lead = Math.min(ports ? 17 : 9, gap / 3)
      const d = [
        start,
        `C ${point(exit, a[cross])}, ${point(exit, lane)}, ${point(first.end + gap, lane)}`,
        `L ${point(last.start - gap, lane)}`,
        `C ${point(entry, lane)}, ${point(entry, b[cross])}, ${point(last.start - lead, b[cross])}`,
        `L ${b.x} ${b.y}`,
      ].join(' ')
      return { d, x, y }
    }

    // Both turns are outside the endpoint layers, including for self-loops.
    // The final segment always approaches the original input in the flow direction.
    // Opposing turns in the same gap need distinct tracks on either side of its middle.
    const reach = Math.min(40, Math.max(0, gap * 0.4))
    const exit = first.end + reach
    const entry = last.start - reach
    const turn = Math.min(16, reach * 0.45)
    const bend = Math.sign(lane) * turn
    const d = [
      start,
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
