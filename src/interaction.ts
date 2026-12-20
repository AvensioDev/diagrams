import type { IVertex } from '@avensio/graph'
import type { DiagramPoint } from './point.js'
import type { DiagramViewport } from './viewport.js'

export interface DiagramDragOptions<V> {
  canMove?: (vertex: V) => boolean
  /** Set false to keep Ctrl + right-drag available for panning. */
  descendants?: boolean
  /** Final positions in diagram units, once per successful gesture. */
  onMove?: (positions: ReadonlyMap<V, DiagramPoint>) => void
}

interface MovableView<V> {
  svg: SVGSVGElement
  viewport: DiagramViewport
  selectedVertices: ReadonlySet<V>
  selectMany: (vertices: Iterable<V>) => void
  branch: (vertices: Iterable<V>) => Set<V>
  vertexAt: (target: EventTarget | null) => V | undefined
  positionOf: (vertex: V) => DiagramPoint | undefined
  setPositions: (positions: ReadonlyMap<V, DiagramPoint>) => void
}

/** Let card controls and nested diagrams own their own keyboard and pointer events. */
export function isCanvasTarget(canvas: SVGSVGElement, target: EventTarget | null): target is Element {
  return target instanceof Element && target.closest('svg.av-diagram') === canvas &&
    !target.closest('a, input, select, textarea, button, [contenteditable]:not([contenteditable=false]), [data-diagram-interactive]')
}

export function bindMovement<V extends IVertex<unknown>>(
  view: MovableView<V>, options: DiagramDragOptions<V>, signal: AbortSignal,
  saveLayout: (vertices: Iterable<V>) => () => void,
) {
  const { svg, viewport } = view
  let suppressClick = false
  let branchDrag = false
  let cancel: (() => void) | undefined
  svg.classList.add('av-draggable')
  signal.addEventListener('abort', () => {
    cancel?.()
    svg.classList.remove('av-draggable')
  }, { once: true })

  svg.addEventListener('click', event => {
    if (!suppressClick || !event.detail || !isCanvasTarget(svg, event.target)) return
    suppressClick = false
    event.preventDefault()
    event.stopPropagation()
  }, { capture: true, signal })
  svg.addEventListener('contextmenu', event => {
    if (branchDrag && isCanvasTarget(svg, event.target)) {
      event.preventDefault()
      branchDrag = false
    }
  }, { capture: true, signal })
  svg.addEventListener('mousedown', event => {
    if (branchDrag && event.button === 2) event.preventDefault()
  }, { capture: true, signal })

  svg.addEventListener('pointerdown', event => {
    if (cancel || svg.matches('[data-orbit], [data-hierarchy]') || (!event.isPrimary && event.pointerType) || !isCanvasTarget(svg, event.target)) return
    branchDrag = suppressClick = false
    if (event.target.closest('[data-port], [data-edge]')) return
    const vertex = view.vertexAt(event.target)
    const selection = view.selectedVertices
    const subtree = options.descendants !== false && event.button === 2 && event.ctrlKey
    if (subtree ? !selection.size && !vertex : event.button !== 0 || !vertex) return
    if (!subtree && vertex && options.canMove?.(vertex) === false) return

    // Delay selection until the drag threshold so a click still toggles normally.
    event.preventDefault()
    branchDrag = subtree
    const target = event.target.closest<SVGGElement>('[data-vertex]') ?? svg
    target.focus({ preventScroll: true })
    const start = viewport.getWorldPointFromEvent(event)
    const events = new AbortController()
    const active = { signal: events.signal }
    let initial: Map<V, DiagramPoint> | undefined
    let final: Map<V, DiagramPoint> | undefined
    let restoreLayout: (() => void) | undefined
    let changedSelection = false
    const finish = (commit: boolean) => {
      events.abort()
      cancel = undefined
      svg.removeAttribute('data-moving')
      if (!initial) return
      if (!commit) {
        view.setPositions(initial)
        restoreLayout?.()
        if (changedSelection) view.selectMany(selection)
      } else if (final?.size) options.onMove?.(final)
    }
    cancel = () => finish(false)
    window.addEventListener('blur', cancel, active)
    window.addEventListener('keydown', key => {
      if (key.key !== 'Escape') return
      key.preventDefault()
      key.stopPropagation()
      finish(false)
    }, { ...active, capture: true })
    window.addEventListener('pointercancel', e => {
      if (e.pointerId === event.pointerId) finish(false)
    }, active)
    window.addEventListener('pointermove', move => {
      if (move.pointerId !== event.pointerId) return
      if (!initial) {
        if (Math.hypot(move.clientX - event.clientX, move.clientY - event.clientY) < 4) return
        suppressClick = !subtree
        svg.setAttribute('data-moving', '')
        if (vertex && !selection.has(vertex) && !(subtree && selection.size)) {
          changedSelection = true
          view.selectMany(event.shiftKey ? [...selection, vertex] : [vertex])
        }
        const roots = view.selectedVertices
        initial = new Map()
        for (const node of subtree ? view.branch(roots) : roots) {
          const point = view.positionOf(node)
          if (point && options.canMove?.(node) !== false) initial.set(node, point)
        }
        restoreLayout = saveLayout(initial.keys())
      }
      const point = viewport.getWorldPointFromEvent(move)
      final = new Map()
      for (const [node, { x, y, z }] of initial) {
        final.set(node, { x: x + point.x - start.x, y: y + point.y - start.y, z })
      }
      view.setPositions(final)
    }, active)
    window.addEventListener('pointerup', up => {
      if (up.pointerId === event.pointerId) finish(true)
    }, active)
  }, { signal })
}
