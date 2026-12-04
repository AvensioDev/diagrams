import { screenToWorld, zoomAt, type ViewBoxLike } from './camera.js'
import { normalizeRect, type Rect } from './geometry.js'
import { svg, setAttributes } from './svg.js'

export interface ViewportOptions {
  onChange?: (box: ViewBoxLike, zoomDelta: number) => void
  onSelection?: (rect: Rect | null) => void
  getViewBox?: () => ViewBoxLike
}

/** Pan, cursor-anchored zoom and rectangle selection in SVG user coordinates. */
export class DiagramViewport {
  private area = svg('rect', { fill: '#7fffd459', stroke: '#26896c', 'pointer-events': 'none' })
  private start = { x: 0, y: 0, z: 0 }
  private current = this.start
  private rect: Rect | null = null
  private selecting = false
  private panning = false
  private readonly events = new AbortController()

  constructor(private canvas: SVGSVGElement, private options: ViewportOptions = {}) {
    const { signal } = this.events
    const initial = this.box()
    canvas.addEventListener('mousedown', event => {
      if (event.button === 1 || event.button === 2) {
        this.panning = true
      } else if (event.button === 0 && !(event.target as Element).closest('[data-vertex], [data-edge], foreignObject')) {
        this.selecting = true
        this.start = this.getWorldPointFromEvent(event)
        this.updateRect(event)
        canvas.append(this.area)
        options.onSelection?.(null)
      }
    }, { signal })
    window.addEventListener('mousemove', event => {
      if (this.selecting) this.updateRect(event)
      if (!this.panning) return
      const box = this.box()
      const bounds = canvas.getBoundingClientRect()
      const scale = Math.min(bounds.width / box.width, bounds.height / box.height)
      if (scale > 0) this.setViewBox({ ...box, minX: box.minX - event.movementX / scale, minY: box.minY - event.movementY / scale }, 0)
      canvas.style.cursor = 'grabbing'
    }, { signal })
    window.addEventListener('mouseup', () => {
      if (this.selecting) options.onSelection?.(this.rect)
      if (this.panning) canvas.style.cursor = 'grab'
      this.selecting = this.panning = false
      this.area.remove()
    }, { signal })
    canvas.addEventListener('wheel', event => {
      event.preventDefault()
      const box = this.box()
      const next = zoomAt(box, this.getWorldPointFromEvent(event), event.deltaY < 0 ? 0.9 : 1.1)
      if (next.width < Math.min(initial.width, initial.height) * 0.25 || next.width > Math.max(initial.width, initial.height) * 10) return
      this.setViewBox(next, event.deltaY < 0 ? -1 : 1)
    }, { passive: false, signal })
  }

  private box(): ViewBoxLike {
    if (this.options.getViewBox) return this.options.getViewBox()
    const { x, y, width, height } = this.canvas.viewBox.baseVal
    return { minX: x, minY: y, width, height }
  }

  setViewBox(box: ViewBoxLike, zoomDelta = 0) {
    this.canvas.setAttribute('viewBox', [box.minX, box.minY, box.width, box.height].join(' '))
    this.options.onChange?.(box, zoomDelta)
  }

  getWorldPointFromEvent(event: MouseEvent) {
    const matrix = this.canvas.getScreenCTM?.()
    if (matrix) {
      const cursor = this.canvas.createSVGPoint()
      cursor.x = event.clientX
      cursor.y = event.clientY
      const point = cursor.matrixTransform(matrix.inverse())
      return { x: point.x, y: point.y, z: 0 }
    }
    const bounds = this.canvas.getBoundingClientRect()
    return screenToWorld({ x: event.clientX - bounds.left, y: event.clientY - bounds.top, z: 0 }, this.box(), bounds)
  }

  private updateRect(event: MouseEvent) {
    this.current = this.getWorldPointFromEvent(event)
    this.rect = normalizeRect(this.start, this.current)
    const { left, top, width, height } = this.rect
    setAttributes(this.area, { x: left, y: top, width, height })
  }

  getSelectionDebug() {
    return { selecting: this.selecting, start: this.start, current: this.current, rect: this.rect }
  }

  dispose() {
    this.events.abort()
    this.area.remove()
  }
}
