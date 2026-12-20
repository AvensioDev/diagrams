import type { IEdge, IVertex } from '@avensio/graph'
import { isCanvasTarget } from './interaction.js'
import type { DiagramPoint } from './point.js'
import { perspective, spherePoint, type PerspectiveOptions } from './projection.js'
import type { NodeBox } from './svg.js'
import type { DiagramViewport } from './viewport.js'

export interface OrbitOptions<V, E> extends PerspectiveOptions {
  /** World coordinates. Defaults to vertex.point, then a point on a sphere. */
  position?: (vertex: V, index: number, count: number) => DiagramPoint
  radius?: number
  weight?: (vertex: V) => number
  edgeWeight?: (edge: E) => number
  inertia?: boolean
  hover?: boolean
}

export interface OrbitPose {
  yaw: number
  pitch: number
  center?: string
}

export interface OrbitController<V> {
  pose(): OrbitPose
  restorePose(pose: OrbitPose): void
  rotate(yaw: number, pitch: number): void
  center(vertex: V): void
  reset(): void
  dispose(): void
}

interface OrbitTarget<V> {
  svg: SVGSVGElement
  viewport: DiagramViewport
  vertexAt: (target: EventTarget | null) => V | undefined
  fitToContent(padding?: number): void
}

interface OrbitNode<V> {
  vertex: V
  group: SVGGElement
  box: NodeBox
}

interface OrbitEdge<E> {
  edge: E
  group: SVGGElement
  path: SVGPathElement
}

type Layer = { group: SVGGElement, depth: number }

function sortByDepth(layers: Layer[]) {
  const parent = layers[0]?.group.parentElement
  if (!parent) return
  layers.sort((a, b) => a.depth - b.depth)
  const focused = document.activeElement
  let before = parent.firstChild
  for (const { group } of layers) {
    if (group === before) before = group.nextSibling
    else if (parent.moveBefore && group.isConnected) parent.moveBefore(group, before)
    else parent.insertBefore(group, before)
  }
  if (focused instanceof SVGElement && focused !== document.activeElement && parent.contains(focused)) focused.focus({ preventScroll: true })
}

function weight(value = 1) {
  return Number.isFinite(value) ? Math.min(3, Math.max(0.25, value)) : 1
}

/** A camera for existing SVG cards. World positions and camera state never enter the graph. */
export class Orbit<V extends IVertex<unknown>, E extends IEdge<unknown>> implements OrbitController<V> {
  private readonly events = new AbortController()
  private readonly points = new Map<V, DiagramPoint>()
  private readonly base = new WeakMap<SVGGElement, NodeBox>()
  private readonly depths = new Map<IVertex<unknown>, number>()
  private radius: number
  private yaw: number
  private pitch: number
  private centerPoint?: V
  private hovered?: V
  private frame?: number
  private drag?: AbortController

  constructor(private view: OrbitTarget<V>, private options: OrbitOptions<V, E>,
    private refresh: () => void, private detach: () => void) {
    this.yaw = options.yaw ?? 0
    this.pitch = options.pitch ?? 0
    this.radius = options.radius ?? 240
    if (!Number.isFinite(this.radius) || this.radius <= 0) throw new RangeError('Invalid orbit radius')
    perspective(options)
    this.bind()
  }

  place(nodes: Iterable<OrbitNode<V>>, fresh: boolean) {
    const cards = Array.from(nodes)
    if (fresh) {
      this.points.clear()
      const direction = this.view.svg.dataset.hierarchy
      this.radius = this.options.radius ?? 240
      let cx = 0, cy = 0
      if (direction && cards.length) {
        let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
        for (const { box } of cards) {
          left = Math.min(left, box.x)
          right = Math.max(right, box.x + box.width)
          top = Math.min(top, box.y)
          bottom = Math.max(bottom, box.y + box.height)
        }
        cx = (left + right) / 2
        cy = (top + bottom) / 2
        this.radius = Math.max(this.radius, Math.hypot(right - left, bottom - top) / 2)
      }
      cards.forEach(({ vertex, group, box }, index) => {
        this.base.set(group, box)
        if (direction) {
          const x = box.x + box.width / 2 - cx, y = box.y + box.height / 2 - cy
          this.points.set(vertex, { x, y, z: (direction === 'left' || direction === 'right' ? x : y) * 0.22 })
          return
        }
        const point = this.options.position?.(vertex, index, cards.length) ?? vertex.point ?? spherePoint(index, cards.length, this.radius)
        this.points.set(vertex, { ...point })
      })
      if (this.centerPoint && !this.points.has(this.centerPoint)) this.centerPoint = undefined
      if (this.hovered && !this.points.has(this.hovered)) this.hovered = undefined
    }
    const layered = this.view.svg.hasAttribute('data-hierarchy')
    const project = perspective({
      yaw: this.yaw, pitch: this.pitch, distance: layered ? this.radius * 4 : this.options.distance ?? this.radius * 4,
      target: this.centerPoint ? this.points.get(this.centerPoint) : layered ? undefined : this.options.target,
    })
    this.depths.clear()
    const layers: Layer[] = []
    const related = this.hovered?.getNeighbours()
    for (const card of cards) {
      const { group, vertex } = card
      const origin = this.base.get(group)!
      const point = project(this.points.get(vertex)!)
      group.style.display = point ? '' : 'none'
      group.toggleAttribute('data-related', this.hovered === vertex || !!related?.has(vertex))
      if (!point) continue
      const { x, y, z, scale } = point
      const size = scale * weight(this.options.weight?.(vertex))
      const width = origin.width * size, height = origin.height * size
      card.box = { x: x - width / 2, y: y - height / 2, width, height }
      group.setAttribute('transform', `translate(${card.box.x} ${card.box.y}) scale(${size}) translate(${-origin.x} ${-origin.y})`)
      group.style.opacity = String(this.opacity(z))
      this.depths.set(vertex, z)
      layers.push({ group, depth: z })
    }
    sortByDepth(layers)
  }

  private opacity(depth: number) {
    return Math.max(0.45, Math.min(1, 0.83 + depth / this.radius * 0.31))
  }

  /** Restore DOM stacking and keyboard order along with the flat geometry. */
  restore(nodes: Iterable<OrbitNode<V>>, edges: Iterable<OrbitEdge<E>>) {
    const cards: Layer[] = [], lines: Layer[] = []
    for (const card of nodes) {
      const { group } = card
      card.box = this.base.get(group) ?? card.box
      group.removeAttribute('transform')
      group.removeAttribute('data-related')
      group.style.display = group.style.opacity = ''
      cards.push({ group, depth: cards.length })
    }
    for (const { group, path } of edges) {
      group.removeAttribute('data-related')
      group.style.display = group.style.opacity = ''
      path.style.removeProperty('--av-depth-width')
      lines.push({ group, depth: lines.length })
    }
    sortByDepth(cards)
    sortByDepth(lines)
  }

  styleEdges(edges: Iterable<OrbitEdge<E>>) {
    const layers: Layer[] = []
    for (const { edge, group, path } of edges) {
      const from = this.depths.get(edge.from), to = this.depths.get(edge.to)
      const visible = from !== undefined && to !== undefined
      group.style.display = visible ? '' : 'none'
      if (!visible) continue
      const depth = (from + to) / 2
      group.style.opacity = String(this.opacity(depth))
      group.toggleAttribute('data-related', this.hovered === edge.from || this.hovered === edge.to)
      const width = Math.min(4, Math.max(0.65, 1.7 + depth / this.radius * 0.55))
      path.style.setProperty('--av-depth-width', String(weight(this.options.edgeWeight?.(edge)) * width))
      layers.push({ group, depth })
    }
    sortByDepth(layers)
  }

  private stop() {
    this.drag?.abort()
    this.drag = undefined
    if (this.frame !== undefined) cancelAnimationFrame(this.frame)
    this.frame = undefined
    this.view.svg.removeAttribute('data-rotating')
  }

  private turn(yaw: number, pitch: number) {
    this.yaw += yaw
    this.pitch += pitch
    this.refresh()
  }

  pose(): OrbitPose {
    return { yaw: this.yaw, pitch: this.pitch, center: this.centerPoint?.uuid }
  }

  restorePose(pose: OrbitPose) {
    this.centerPoint = [...this.points.keys()].find(v => v.uuid === pose.center)
    this.rotate(pose.yaw - this.yaw, pose.pitch - this.pitch)
  }

  rotate(yaw: number, pitch: number) {
    if (this.events.signal.aborted || !Number.isFinite(yaw) || !Number.isFinite(pitch)) return
    this.stop()
    this.turn(yaw, pitch)
  }

  center(vertex: V) {
    if (!this.points.has(vertex) || this.events.signal.aborted) return
    this.stop()
    this.centerPoint = vertex
    this.refresh()
    const { width, height } = this.view.viewport.viewBox
    this.view.viewport.setViewBox({ minX: -width / 2, minY: -height / 2, width, height })
  }

  reset() {
    if (this.events.signal.aborted) return
    this.stop()
    this.yaw = this.options.yaw ?? 0
    this.pitch = this.options.pitch ?? 0
    this.centerPoint = undefined
    this.refresh()
    this.view.fitToContent(50)
  }

  private spin(dx: number, dy: number) {
    if (this.options.inertia === false || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    let time = performance.now()
    const next = (now: number) => {
      const elapsed = Math.min(40, Math.max(0, now - time))
      time = now
      const decay = Math.exp(-elapsed / 240)
      dx *= decay
      dy *= decay
      this.turn(dx * elapsed, dy * elapsed)
      if (!this.events.signal.aborted && Math.hypot(dx, dy) > 0.00004) this.frame = requestAnimationFrame(next)
      else this.frame = undefined
    }
    if (Math.hypot(dx, dy) > 0.00004) this.frame = requestAnimationFrame(next)
  }

  private bind() {
    const { svg } = this.view
    const { signal } = this.events
    let dragged = false
    svg.setAttribute('data-orbit', '')
    svg.addEventListener('pointerdown', event => {
      if (!isCanvasTarget(svg, event.target) || event.pointerType && !event.isPrimary) return
      this.stop()
      dragged = false
      if (event.button !== 0 || event.target.closest('.av-action')) return
      event.preventDefault()
      const target = event.target.closest<SVGGElement>('[data-vertex]') ?? svg
      target.focus({ preventScroll: true })
      const drag = this.drag = new AbortController()
      const active = { signal: drag.signal }
      let last = event
      let dx = 0, dy = 0
      window.addEventListener('pointermove', e => {
        if (e.pointerId !== event.pointerId) return
        if (!dragged && Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) < 4) return
        this.hovered = undefined
        dragged = true
        svg.setAttribute('data-rotating', '')
        const elapsed = Math.max(8, e.timeStamp - last.timeStamp)
        const yaw = (e.clientX - last.clientX) * 0.008
        const pitch = (last.clientY - e.clientY) * 0.008
        dx = Math.min(0.006, Math.max(-0.006, yaw / elapsed))
        dy = Math.min(0.006, Math.max(-0.006, pitch / elapsed))
        this.turn(yaw, pitch)
        last = e
      }, active)
      window.addEventListener('pointerup', e => {
        if (e.pointerId !== event.pointerId) return
        this.stop()
        if (dragged && e.timeStamp - last.timeStamp < 90) this.spin(dx, dy)
      }, active)
      window.addEventListener('pointercancel', e => {
        if (e.pointerId === event.pointerId) this.stop()
      }, active)
    }, { signal })
    svg.addEventListener('click', event => {
      if (dragged && event.detail) event.stopPropagation()
    }, { signal, capture: true })
    svg.addEventListener('dblclick', event => {
      if (dragged || !isCanvasTarget(svg, event.target)) return
      const vertex = this.view.vertexAt(event.target)
      if (vertex) this.center(vertex)
    }, { signal })
    const hover = (vertex?: V) => {
      if (this.drag || this.frame !== undefined || vertex === this.hovered) return
      this.hovered = vertex
      this.refresh()
    }
    if (this.options.hover !== false) {
      svg.addEventListener('pointerover', event => hover(this.view.vertexAt(event.target)), { signal })
      svg.addEventListener('pointermove', event => hover(this.view.vertexAt(event.target)), { signal })
      svg.addEventListener('pointerleave', () => hover(), { signal })
    }
    svg.addEventListener('keydown', event => {
      if (event.key === 'Escape' && isCanvasTarget(svg, event.target)) this.stop()
    }, { signal })
    window.addEventListener('blur', () => this.stop(), { signal })
  }

  dispose() {
    if (this.events.signal.aborted) return
    this.events.abort()
    this.stop()
    this.points.clear()
    this.depths.clear()
    this.view.svg.removeAttribute('data-orbit')
    this.detach()
  }
}
