export interface NodeDragHandlers {
  start: (event: PointerEvent) => void
  move: (event: PointerEvent) => void
  end?: () => void
}

export function bindNodeDrag(group: SVGGElement, handlers: NodeDragHandlers, signal?: AbortSignal) {
  group.addEventListener('pointerdown', event => {
    if (group.ownerSVGElement?.matches('[data-orbit], [data-hierarchy]') || event.button !== 0 || !event.isPrimary && event.pointerType) return
    event.preventDefault()
    event.stopPropagation()
    const canvas = group.ownerSVGElement!
    const cursor = canvas.style.cursor
    canvas.style.cursor = 'grabbing'
    const drag = new AbortController()
    const stop = () => {
      drag.abort()
      signal?.removeEventListener('abort', stop)
      canvas.style.cursor = cursor
      handlers.end?.()
    }
    signal?.addEventListener('abort', stop, { once: true })
    group.setPointerCapture?.(event.pointerId)
    handlers.start(event)
    group.focus()
    group.addEventListener('pointermove', e => {
      if (e.pointerId === event.pointerId) handlers.move(e)
    }, { signal: drag.signal })
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      window.addEventListener(type, e => {
        if (e.pointerId === event.pointerId) stop()
      }, { signal: drag.signal })
    }
  }, { signal })
}
