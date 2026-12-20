import type { EdgeEnding } from './schema.js'
import { svg } from './svg.js'

/** Reuse one marker per shape and offset within a diagram. */
export class EdgeMarkers {
  private readonly prefix = 'av-arrow-' + crypto.randomUUID()
  private readonly ids = new Map<string, string>()

  constructor(private defs: SVGDefsElement) {}

  apply(path: SVGPathElement, side: 'start' | 'end', shape: EdgeEnding, pin: boolean) {
    if (shape === 'none') {
      path.removeAttribute('marker-' + side)
      return
    }
    const key = shape + (pin ? '-port' : '')
    let id = this.ids.get(key)
    if (!id) {
      id = this.prefix + '-' + key
      this.ids.set(key, id)
      const marker = svg('marker', {
        id, viewBox: '0 0 16 16', refX: pin ? 21 : 13, refY: 8,
        markerWidth: 16, markerHeight: 16, markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse',
      })
      const d = shape === 'circle' ? 'M 12 8 A 4 4 0 1 1 4 8 A 4 4 0 1 1 12 8 Z'
        : shape === 'diamond' ? 'M 2 8 L 7 3.5 L 12 8 L 7 12.5 Z'
        : shape === 'triangle' ? 'M 1 2 L 13 8 L 1 14 Z'
        : 'M 4 3.5 L 12 8 L 4 12.5'
      const symbol = svg('path', { class: shape === 'arrow' ? 'av-arrow' : 'av-arrow av-solid', d })
      if (shape === 'triangle') symbol.style.stroke = 'none'
      marker.append(symbol)
      this.defs.append(marker)
    }
    path.setAttribute('marker-' + side, `url(#${id})`)
  }
}
