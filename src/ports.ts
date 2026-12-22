import type { EdgePorts } from '@avensio/graph'
import type { LayoutDirection } from './layout.js'
import { drawPortHint } from './portHint.js'
import { setAttributes, sideAnchor, svg, type Anchor, type NodeBox } from './svg.js'
import type { DiagramViewport } from './viewport.js'

export interface DiagramPort {
  /** Stable within one vertex and direction, independent of label and display order. */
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

export type { EdgePorts } from '@avensio/graph'

export interface PortOptions<V, E> {
  ports?: (vertex: V) => readonly DiagramPort[]
  /** Match an existing edge to an output and an input by port ID. */
  edgePorts?: (edge: E) => EdgePorts | undefined
  /**
   * Called for visible candidates during a gesture and again on submission.
   * Keep this check side-effect free. Return true to accept, false or a diagnostic to reject.
   */
  validateConnection?: (connection: PortConnection<V>) => boolean | string
  onInvalidConnection?: (connection: PortConnection<V>, reason?: string) => void
  /** Submit a request. The application owns the edit and graph mutation. */
  onConnect?: (connection: PortConnection<V>) => void
}

interface PortView<V> extends PortEndpoint<V>, Anchor {
  group: SVGGElement
  title: SVGTitleElement
  mark: SVGPathElement
}

function connectionRequest<V>(a: PortView<V>, b: PortView<V>): PortConnection<V> {
  const [from, to] = a.port.direction === 'output' ? [a, b] : [b, a]
  return {
    from: { vertex: from.vertex, port: from.port },
    to: { vertex: to.vertex, port: to.port },
  }
}

export function portRoute(a: Anchor, b: Anchor, direction: LayoutDirection, startMarker = false) {
  const x = (a.x + b.x) / 2
  const y = (a.y + b.y) / 2
  const horizontal = direction === 'left' || direction === 'right'
  const sign = direction === 'left' || direction === 'up' ? -1 : 1
  const span = sign * (horizontal ? b.x - a.x : b.y - a.y)
  // Keep the control points inside a narrow forward gap, even while dragging.
  const offset = sign * (span > 0 ? span / 2 : Math.max(28, -span / 2))
  const dx = horizontal ? offset : 0
  const dy = horizontal ? 0 : offset
  // Keep the open arrow centred on a straight shaft just before the pin.
  const lead = sign * Math.min(17, Math.abs(span) / 3)
  const endX = horizontal ? b.x - lead : b.x
  const endY = horizontal ? b.y : b.y - lead
  const start = startMarker ? ` L ${horizontal ? a.x + lead : a.x} ${horizontal ? a.y : a.y + lead}` : ''
  const d = `M ${a.x} ${a.y}${start} C ${a.x + dx} ${a.y + dy}, ${b.x - dx} ${b.y - dy}, ${endX} ${endY} L ${b.x} ${b.y}`
  return { d, x, y }
}

/** Per-view port controls, separate from the node buttons and their drag handles. */
export class PortLayer<V extends { uuid?: string }, E> {
  direction: LayoutDirection = 'right'
  private readonly layer = svg('g', { class: 'av-ports' })
  private readonly preview = svg('path', { class: 'av-link av-preview', 'pointer-events': 'none' })
  private readonly hint = svg('g', { class: 'av-port-hint', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true', 'pointer-events': 'none' })
  private readonly views = new Map<V, Map<string, PortView<V>>>()
  private readonly elements = new WeakMap<Element, PortView<V>>()
  private inspected?: PortView<V>
  private rejection?: string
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
    this.layer.append(this.hint)
    const unsubscribe = viewport.onChange(() => this.refreshHint())
    signal.addEventListener('abort', unsubscribe, { once: true })
    this.layer.addEventListener('click', event => {
      event.stopPropagation()
      const view = this.lookup(event.target)
      if (view && !this.suppressClick) this.activate(view)
      this.suppressClick = false
    }, { signal })
    this.layer.addEventListener('pointerdown', event => this.startDrag(event), { signal })
    this.layer.addEventListener('focusin', event => {
      const view = this.lookup(event.target)
      if (!view || this.preview.parentNode) return
      if (view.group.matches(':focus-visible')) {
        this.viewport.reveal({ x: view.x - 12, y: view.y - 12, width: 24, height: 24 })
      }
      this.showHint(view)
    }, { signal })
    this.layer.addEventListener('pointerover', event => {
      if (!this.preview.parentNode) this.showHint(this.lookup(event.target))
    }, { signal })
    for (const type of ['pointerout', 'focusout'] as const) {
      this.layer.addEventListener(type, event => {
        if (this.preview.parentNode || this.lookup(event.target) !== this.inspected) return
        if (this.lookup(event.relatedTarget) !== this.inspected) this.showHint()
      }, { signal })
    }
    this.layer.addEventListener('keydown', event => {
      const view = this.lookup(event.target)
      if (!view || (event.key !== 'Enter' && event.key !== ' ')) return
      event.stopPropagation()
      event.preventDefault()
      if (!event.repeat) this.activate(view)
    }, { signal })
    canvas.addEventListener('pointerdown', event => {
      if ((event.target as Element).closest('svg.av-diagram') === canvas && !this.lookup(event.target)) this.cancel()
    }, { signal })
    canvas.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || !(this.drag || this.selected || this.inspected)) return
      if ((event.target as Element).closest('svg.av-diagram') !== canvas) return
      event.stopPropagation()
      event.preventDefault()
      const origin = this.drag?.source ?? this.selected
      origin?.group.focus()
      this.cancel()
    }, { signal })
    window.addEventListener('blur', () => this.cancel(), { signal })
  }

  draw(vertex: V, title: string, box: NodeBox, ports: readonly DiagramPort[]) {
    const row = this.views.get(vertex) ?? new Map<string, PortView<V>>()
    this.views.set(vertex, row)
    const keys = new Set<string>()
    const ordered = Array.from(ports.entries())
    for (const direction of ['input', 'output'] as const) {
      const side = ordered.filter(([, port]) => port.direction === direction)
      side.forEach(([order, port], index) => {
        const key = direction + ':' + port.id
        if (!port.id || keys.has(key)) throw new TypeError('Port IDs must be nonempty and unique on each side')
        keys.add(key)
        let view = row.get(key)
        if (!view) {
          const group = svg('g', { class: 'av-port', 'data-port': port.id, 'data-direction': direction })
          const hint = svg('title')
          const mark = svg('path', { class: 'av-port-mark', 'pointer-events': 'none' })
          group.append(hint, svg('circle', { r: 12, fill: 'transparent' }), svg('circle', { r: 6, class: 'av-pin' }), mark)
          if (this.options.onConnect) setAttributes(group, { role: 'button', tabindex: 0, 'aria-pressed': 'false' })
          view = { group, vertex, port, title: hint, mark, x: 0, y: 0 }
          this.layer.insertBefore(group, this.hint.parentNode ? this.hint : null)
          this.elements.set(group, view)
          row.set(key, view)
        }
        view.port = port
        if (port.label === undefined) delete view.group.dataset.label
        else view.group.dataset.label = port.label
        const anchor = sideAnchor(box, this.direction, direction, (index + 1) / (side.length + 1))
        view.x = anchor.x
        view.y = anchor.y
        view.title.textContent = title + ' · ' + (port.label ?? direction + ' ' + port.id)
        setAttributes(view.group, {
          'data-owner': vertex.uuid!,
          'data-index': order,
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

  get(vertex: V, direction: DiagramPort['direction'], id: string) {
    return this.views.get(vertex)?.get(direction + ':' + id)?.group
  }

  edgeAnchors(ports: EdgePorts | undefined, from: V, to: V) {
    if (!ports) return
    const a = this.views.get(from)?.get('output:' + ports.from)
    const b = this.views.get(to)?.get('input:' + ports.to)
    if (a && b) return { from: a, to: b }
  }

  private remove(view: PortView<V>) {
    if (view === this.selected || view === this.drag?.source) this.cancel()
    if (view === this.inspected) this.showHint()
    this.elements.delete(view.group)
    view.group.remove()
  }

  private lookup(target: EventTarget | null) {
    const group = target instanceof Element ? target.closest('.av-port') : null
    return group ? this.elements.get(group) : undefined
  }

  private targetAt(event: PointerEvent) {
    const element = this.canvas.ownerDocument.elementFromPoint?.(event.clientX, event.clientY) ?? event.target
    const target = this.lookup(element)
    if (target && target.port.direction !== this.selected?.port.direction) return target
  }

  /** Re-evaluate only after the whole view is up to date, including ports added mid-gesture. */
  refreshTargets() {
    if (this.selected) this.markTargets(this.selected)
    this.refreshHint()
  }

  private markTargets(source: PortView<V>) {
    for (const row of this.views.values()) {
      for (const target of row.values()) {
        if (target.port.direction === source.port.direction) continue
        const result = this.options.validateConnection?.(connectionRequest(source, target)) ?? true
        const valid = result === true
        setAttributes(target.group, {
          'data-connection-target': valid ? 'valid' : 'invalid',
          'aria-description': valid ? 'Available' : result || 'Connection not allowed',
        })
        target.mark.setAttribute('d', valid ? 'M -4 0 L -1 3 L 4 -3' : 'M -3 -3 L 3 3 M -3 3 L 3 -3')
      }
    }
  }

  private refreshHint() {
    if (this.inspected) this.showHint(this.inspected, this.rejection)
  }

  private showHint(view?: PortView<V>, rejection?: string) {
    this.inspected = view
    this.rejection = rejection
    if (!view) {
      this.hint.replaceChildren()
      this.hint.removeAttribute('aria-label')
      this.hint.removeAttribute('data-invalid')
      return
    }
    const name = view.title.textContent ?? ''
    const description = rejection ?? view.group.getAttribute('aria-description')
    const message = description ? name + '\n' + description : name
    if (this.hint.getAttribute('aria-label') !== message) this.hint.setAttribute('aria-label', message)
    this.hint.toggleAttribute('data-invalid', !!rejection || view.group.dataset.connectionTarget === 'invalid')
    drawPortHint(this.hint, this.viewport, view, this.direction, view.port.direction === 'input', message)
  }

  cancel() {
    this.drag?.events.abort()
    this.drag = undefined
    this.preview.remove()
    this.clearTargets()
  }

  private clearTargets() {
    this.showHint()
    if (!this.selected) return
    for (const group of this.layer.querySelectorAll<SVGGElement>('[data-connection-target]')) {
      group.removeAttribute('data-connection-target')
      group.removeAttribute('aria-description')
      this.elements.get(group)!.mark.removeAttribute('d')
    }
    this.selected.group.setAttribute('aria-pressed', 'false')
    this.selected = undefined
  }

  private begin(view: PortView<V>) {
    this.selected = view
    view.group.setAttribute('aria-pressed', 'true')
    this.refreshTargets()
  }

  private activate(view: PortView<V>) {
    const previous = this.selected
    this.cancel()
    if (previous === view) return
    if (!previous || previous.port.direction === view.port.direction) {
      this.begin(view)
      return
    }
    this.connect(previous, view)
  }

  private connect(a: PortView<V>, b: PortView<V>) {
    const request = connectionRequest(a, b)
    const result = this.options.validateConnection?.(request) ?? true
    if (result === true) this.options.onConnect?.(request)
    else {
      this.showHint(b, result || 'Connection not allowed')
      this.options.onInvalidConnection?.(request, result || undefined)
    }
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
        this.clearTargets()
        this.begin(source)
        this.layer.prepend(this.preview)
        this.suppressClick = true
      }
      const target = this.targetAt(move)
      if (this.inspected !== target) this.showHint(target)
      const point = target ?? this.viewport.getWorldPointFromEvent(move)
      const curve = source.port.direction === 'output'
        ? portRoute(source, point, this.direction) : portRoute(point, source, this.direction)
      this.preview.setAttribute('d', curve.d)
    }, { signal })
    window.addEventListener('pointerup', up => {
      if (up.pointerId !== event.pointerId) return
      events.abort()
      this.drag = undefined
      if (!this.preview.parentNode) return
      const target = this.targetAt(up)
      this.cancel()
      if (target) this.connect(source, target)
    }, { signal })
    window.addEventListener('pointercancel', e => {
      if (e.pointerId === event.pointerId) this.cancel()
    }, { signal })
  }
}
