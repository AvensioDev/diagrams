import { setAttributes, svg, type NodeBox } from './svg.js'
import type { DiagramViewport } from './viewport.js'

export interface DiagramPort {
  id: string
  direction: 'input' | 'output'
  label?: string
  type?: string
}

export interface PortEndpoint<V> {
  vertex: V
  port: DiagramPort
}

export interface PortConnection<V> {
  from: PortEndpoint<V>
  to: PortEndpoint<V>
}

export interface PortOptions<V, E> {
  ports?: (vertex: V) => readonly DiagramPort[]
  /** Match an existing edge to an output and an input by port ID. */
  edgePorts?: (edge: E) => { from: string, to: string } | undefined
  /** Return true to accept, false or a diagnostic to reject. */
  validateConnection?: (connection: PortConnection<V>) => boolean | string
  onInvalidConnection?: (connection: PortConnection<V>, reason?: string) => void
  /** Submit a request. The application owns the edit and graph mutation. */
  onConnect?: (connection: PortConnection<V>) => void
}

interface Anchor { x: number, y: number }

interface PortView<V> extends PortEndpoint<V>, Anchor {
  group: SVGGElement
  title: SVGTitleElement
}

function route(a: Anchor, b: Anchor) {
  const x = (a.x + b.x) / 2
  const y = (a.y + b.y) / 2
  const offset = Math.max(28, Math.abs(b.x - a.x) / 2)
  return { d: `M ${a.x} ${a.y} C ${a.x + offset} ${a.y}, ${b.x - offset} ${b.y}, ${b.x} ${b.y}`, x, y }
}

/** Per-view port controls, separate from the node buttons and their drag handles. */
export class PortLayer<V, E> {
  private readonly layer = svg('g', { class: 'av-ports' })
  private readonly preview = svg('path', { class: 'av-link av-preview', 'pointer-events': 'none' })
  private readonly views = new Map<V, Map<string, PortView<V>>>()
  private readonly elements = new WeakMap<Element, PortView<V>>()
  private selected?: PortView<V>
  private drag?: { events: AbortController, source: PortView<V> }
  private suppressClick = false

  constructor(
    private canvas: SVGSVGElement,
    private viewport: DiagramViewport,
    private options: PortOptions<V, E>,
    signal: AbortSignal,
  ) {
    canvas.append(this.layer)
    signal.addEventListener('abort', () => {
      this.cancel()
      this.layer.remove()
      this.views.clear()
    }, { once: true })
    if (!options.onConnect) return
    this.layer.addEventListener('click', event => {
      event.stopPropagation()
      const view = this.lookup(event.target)
      if (view && !this.suppressClick) this.activate(view)
      this.suppressClick = false
    }, { signal })
    this.layer.addEventListener('pointerdown', event => this.startDrag(event), { signal })
    this.layer.addEventListener('keydown', event => {
      const view = this.lookup(event.target)
      if (!view || (event.key !== 'Enter' && event.key !== ' ')) return
      event.stopPropagation()
      event.preventDefault()
      this.activate(view)
    }, { signal })
    canvas.addEventListener('pointerdown', event => {
      if ((event.target as Element).closest('svg.av-diagram') === canvas && !this.lookup(event.target)) this.cancel()
    }, { signal })
    canvas.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !(this.drag || this.selected)) return
      if ((event.target as Element).closest('svg.av-diagram') !== canvas) return
      event.stopPropagation()
      event.preventDefault()
      const origin = this.drag?.source ?? this.selected
      this.cancel()
      origin?.group.focus()
    }, { signal })
  }

  draw(vertex: V, title: string, box: NodeBox, ports: readonly DiagramPort[]) {
    const row = this.views.get(vertex) ?? new Map<string, PortView<V>>()
    this.views.set(vertex, row)
    const keys = new Set<string>()
    for (const direction of ['input', 'output'] as const) {
      const side = ports.filter(port => port.direction === direction)
      side.forEach((port, index) => {
        const key = direction + ':' + port.id
        if (!port.id || keys.has(key)) throw new TypeError('Port IDs must be nonempty and unique on each side')
        keys.add(key)
        let view = row.get(key)
        if (!view) {
          const group = svg('g', { class: 'av-port', 'data-port': port.id, 'data-direction': direction })
          const hint = svg('title')
          group.append(hint, svg('circle', { r: 12, fill: 'transparent' }), svg('circle', { r: 6, class: 'av-pin' }))
          if (this.options.onConnect) setAttributes(group, { role: 'button', tabindex: 0, 'aria-pressed': 'false' })
          view = { group, vertex, port, title: hint, x: 0, y: 0 }
          this.layer.append(group)
          this.elements.set(group, view)
          row.set(key, view)
        }
        view.port = port
        view.x = direction === 'input' ? box.x : box.x + box.width
        view.y = box.y + box.height * (index + 1) / (side.length + 1)
        view.title.textContent = title + ' · ' + (port.label ?? direction + ' ' + port.id)
        setAttributes(view.group, {
          'data-type': port.type ?? '',
          'aria-label': view.title.textContent,
          transform: `translate(${view.x} ${view.y})`,
        })
      })
    }
    for (const [key, view] of row) {
      if (keys.has(key)) continue
      this.remove(view)
      row.delete(key)
    }
  }

  forget(vertex: V) {
    for (const view of this.views.get(vertex)?.values() ?? []) this.remove(view)
    this.views.delete(vertex)
  }

  edgePath(edge: E, from: V, to: V) {
    const ports = this.options.edgePorts?.(edge)
    if (!ports) return
    const a = this.views.get(from)?.get('output:' + ports.from)
    const b = this.views.get(to)?.get('input:' + ports.to)
    if (a && b) return route(a, b)
  }

  private remove(view: PortView<V>) {
    if (view === this.selected || view === this.drag?.source) this.cancel()
    this.elements.delete(view.group)
    view.group.remove()
  }

  private lookup(target: EventTarget | null) {
    const group = target instanceof Element ? target.closest('.av-port') : null
    return group ? this.elements.get(group) : undefined
  }

  private cancel() {
    this.drag?.events.abort()
    this.drag = undefined
    this.preview.remove()
    this.selected?.group.setAttribute('aria-pressed', 'false')
    this.selected = undefined
  }

  private activate(view: PortView<V>) {
    const previous = this.selected
    this.cancel()
    if (previous === view) return
    if (!previous || previous.port.direction === view.port.direction) {
      this.selected = view
      view.group.setAttribute('aria-pressed', 'true')
      return
    }
    this.connect(previous, view)
  }

  private connect(a: PortView<V>, b: PortView<V>) {
    const endpoint = ({ vertex, port }: PortView<V>) => ({ vertex, port })
    const [from, to] = a.port.direction === 'output' ? [a, b] : [b, a]
    const request = { from: endpoint(from), to: endpoint(to) }
    const result = this.options.validateConnection?.(request) ?? true
    if (result === true) this.options.onConnect?.(request)
    else this.options.onInvalidConnection?.(request, result || undefined)
  }

  private startDrag(event: PointerEvent) {
    const source = this.lookup(event.target)
    if (!source || event.button !== 0 || this.drag) return
    this.suppressClick = false
    source.group.focus()
    const events = new AbortController()
    this.drag = { source, events }
    const { signal } = events
    window.addEventListener('pointermove', move => {
      if (move.pointerId !== event.pointerId) return
      if (!this.preview.parentNode) {
        if (Math.hypot(move.clientX - event.clientX, move.clientY - event.clientY) < 4) return
        this.layer.prepend(this.preview)
        this.suppressClick = true
      }
      const point = this.viewport.getWorldPointFromEvent(move)
      const curve = source.port.direction === 'output' ? route(source, point) : route(point, source)
      this.preview.setAttribute('d', curve.d)
    }, { signal })
    window.addEventListener('pointerup', up => {
      if (up.pointerId !== event.pointerId) return
      events.abort()
      this.drag = undefined
      if (!this.preview.parentNode) return
      const target = this.lookup(this.canvas.ownerDocument.elementFromPoint?.(up.clientX, up.clientY) ?? up.target)
      this.cancel()
      if (target && source.port.direction !== target.port.direction) this.connect(source, target)
    }, { signal })
    window.addEventListener('pointercancel', e => {
      if (e.pointerId === event.pointerId) this.cancel()
    }, { signal })
    window.addEventListener('blur', () => this.cancel(), { signal })
  }
}
