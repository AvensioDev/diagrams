import { screenToWorld, zoomAt, type ViewBoxLike } from './camera.js'
import { normalizeRect, type Rect } from './geometry.js'
import { svg, setAttributes, type NodeBox } from './svg.js'

export interface ViewportOptions {
  onChange?: (box: ViewBoxLike, zoomDelta: number) => void
  onSelection?: (rect: Rect | null) => void
  getViewBox?: () => ViewBoxLike
}

/** Pan, cursor-anchored zoom and rectangle selection in SVG user coordinates. */
export class DiagramViewport {
  private area = svg('rect', { fill: '#7fffd459', stroke: '#26896c', 'pointer-events': 'none', 'data-av-transient': '' })
  private start = { x: 0, y: 0, z: 0 }
  private current = this.start
  private rect: Rect | null = null
  private selecting = false
  private panning = false
  private events?: AbortController
  private readonly listeners = new Set<(box: ViewBoxLike) => void>()
  private observer?: ResizeObserver
  private manual = false
  zoomCount = 0

  constructor(private canvas: SVGSVGElement, private options: ViewportOptions = {}, interactive = true) {
    if (interactive) this.enable(options)
  }

  get autoFit() { return !this.manual }

  /** Rendered CSS pixels per SVG unit for the default aspect-preserving viewport. */
  get zoomFactor() {
    const { width, height } = this.viewBox
    const scale = Math.min(this.canvas.clientWidth / width, this.canvas.clientHeight / height)
    return Number.isFinite(scale) && scale > 0 ? scale : 1
  }

  /** Horizontal viewBox units per CSS pixel. */
  get horizontalUnitsPerPixel() {
    const width = this.canvas.clientWidth
    return width > 0 && this.viewBox.width > 0 ? this.viewBox.width / width : 1
  }

  set horizontalUnitsPerPixel(value: number) {
    this.setZoomFactor(this.zoomFactor * this.horizontalUnitsPerPixel / value)
  }

  /** Set absolute magnification around an SVG point, defaulting to the view center. */
  setZoomFactor(factor: number, anchor?: { x: number, y: number }) {
    const box = this.viewBox
    if (!Number.isFinite(factor) || factor <= 0 || !this.canvas.clientWidth || !this.canvas.clientHeight || box.width <= 0 || box.height <= 0) return
    const point = anchor ?? { x: box.minX + box.width / 2, y: box.minY + box.height / 2 }
    const next = zoomAt(box, { x: point.x, y: point.y, z: 0 }, this.zoomFactor / factor)
    if (Object.values(next).every(Number.isFinite) && next.width > 0 && next.height > 0) this.setViewBox(next)
  }

  /** Observe camera changes, including changes to the rendered viewport size. */
  onChange(listener: (box: ViewBoxLike) => void) {
    this.listeners.add(listener)
    if (!this.observer && typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(() => {
        for (const notify of this.listeners) notify(this.viewBox)
      })
      this.observer.observe(this.canvas)
    }
    return () => {
      this.listeners.delete(listener)
      if (!this.listeners.size) {
        this.observer?.disconnect()
        this.observer = undefined
      }
    }
  }

  enable(options: ViewportOptions = {}) {
    this.events?.abort()
    this.area.remove()
    this.selecting = this.panning = false
    this.events = new AbortController()
    this.options = options
    this.manual = true
    const { signal } = this.events
    const canvas = this.canvas
    let initial = { ...this.viewBox }
    const inNestedDiagram = (target: EventTarget | null) => {
      const diagram = target instanceof Element ? target.closest('svg.av-diagram') : null
      return diagram !== null && diagram !== canvas && canvas.contains(diagram)
    }
    canvas.addEventListener('mousedown', event => {
      if (event.defaultPrevented || inNestedDiagram(event.target)) return
      if (event.button === 1 || event.button === 2) {
        event.preventDefault()
        this.panning = true
      } else if (event.button === 0 && !canvas.hasAttribute('data-orbit') && !(event.target as Element).closest('[data-vertex], [data-edge], [data-port], foreignObject')) {
        // A marquee can cross HTML cards inside foreignObject. Suppress the
        // browser's text drag at the origin, before it reaches the first card.
        event.preventDefault()
        canvas.focus({ preventScroll: true })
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
      const box = this.viewBox
      const bounds = canvas.getBoundingClientRect()
      const scale = Math.min(bounds.width / box.width, bounds.height / box.height)
      if (scale > 0) this.setViewBox({ ...box, minX: box.minX - event.movementX / scale, minY: box.minY - event.movementY / scale }, 0)
      canvas.style.cursor = 'grabbing'
    }, { signal })
    const stop = () => {
      if (this.panning) canvas.style.cursor = 'grab'
      this.selecting = this.panning = false
      this.area.remove()
    }
    window.addEventListener('mouseup', () => {
      if (this.selecting) options.onSelection?.(this.rect)
      stop()
    }, { signal })
    window.addEventListener('blur', stop, { signal })
    signal.addEventListener('abort', stop, { once: true })
    canvas.addEventListener('wheel', event => {
      if (inNestedDiagram(event.target) || event.defaultPrevented) return
      event.preventDefault()
      const box = this.viewBox
      if (!event.deltaY || box.width <= 0 || box.height <= 0) return
      if (initial.width <= 0 || initial.height <= 0) initial = { ...box }
      const next = zoomAt(box, this.getWorldPointFromEvent(event), event.deltaY < 0 ? 0.9 : 1.1)
      if (next.width < Math.min(initial.width, initial.height) * 0.25 || next.width > Math.max(initial.width, initial.height) * 10) return
      this.setViewBox(next, event.deltaY < 0 ? -1 : 1)
    }, { passive: false, signal })
  }

  get viewBox(): ViewBoxLike {
    if (this.options.getViewBox) return this.options.getViewBox()
    const box = this.canvas.viewBox.baseVal
    if (this.canvas.hasAttribute('viewBox')) return { minX: box.x, minY: box.y, width: box.width, height: box.height }
    return { minX: 0, minY: 0, width: this.canvas.clientWidth, height: this.canvas.clientHeight }
  }

  fit(box: ViewBoxLike) {
    if (this.autoFit) this.canvas.setAttribute('width', String(box.width))
    this.apply(box, 0)
  }

  /** A portable camera, independent of the current SVG and its event handlers. */
  snapshot() {
    const raw = this.canvas.getAttribute('viewBox')
    const width = this.canvas.getAttribute('width')
    const { manual, zoomCount, viewBox } = this
    return { raw, width, manual, zoomCount, viewBox: { ...viewBox } }
  }

  restore({ raw, width, manual, zoomCount, viewBox }: ReturnType<DiagramViewport['snapshot']>) {
    this.manual = manual
    this.apply(viewBox, zoomCount - this.zoomCount)
    if (raw === null) this.canvas.removeAttribute('viewBox')
    else this.canvas.setAttribute('viewBox', raw)
    if (width === null) this.canvas.removeAttribute('width')
    else this.canvas.setAttribute('width', width)
  }

  /** Restore a temporary camera without accumulating SVG baseVal rounding or wheel steps. */
  save() {
    const snapshot = this.snapshot()
    return () => this.restore(snapshot)
  }

  /** Center an off-screen focus target without changing the zoom level. */
  reveal(box: NodeBox) {
    const camera = this.viewBox
    if (camera.width <= 0 || camera.height <= 0) return
    if (box.x >= camera.minX && box.x + box.width <= camera.minX + camera.width &&
        box.y >= camera.minY && box.y + box.height <= camera.minY + camera.height) return
    this.setViewBox({
      ...camera,
      minX: box.x + (box.width - camera.width) / 2,
      minY: box.y + (box.height - camera.height) / 2,
    })
  }

  setViewBox(box: ViewBoxLike, zoomDelta = 0) {
    this.manual = true
    this.apply(box, zoomDelta)
  }

  private apply(box: ViewBoxLike, zoomDelta: number) {
    this.zoomCount += zoomDelta
    this.canvas.setAttribute('viewBox', [box.minX, box.minY, box.width, box.height].join(' '))
    this.options.onChange?.(box, zoomDelta)
    for (const notify of this.listeners) notify(box)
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
    return screenToWorld({ x: event.clientX - bounds.left, y: event.clientY - bounds.top, z: 0 }, this.viewBox, bounds)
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
    this.events?.abort()
    this.observer?.disconnect()
    this.listeners.clear()
    this.area.remove()
  }
}
