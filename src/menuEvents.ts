type OpenMenu = (element: Element, x: number, y: number) => void

/** Some browsers send contextmenu on press, others on release. A pan must do neither. */
export function bindMenuEvents(canvas: SVGSVGElement, signal: AbortSignal, open?: OpenMenu) {
  const owns = (target: EventTarget | null): target is Element =>
    target instanceof Element && target.closest('svg.av-diagram') === canvas
  let press: { x: number, y: number, pending?: () => void } | undefined
  let dragged = false

  canvas.addEventListener('contextmenu', event => {
    if (!owns(event.target) || event.defaultPrevented) return
    event.preventDefault()
    if (!open || dragged) return
    const element = event.target
    const show = () => open(element, event.clientX, event.clientY)
    if (press) press.pending = show
    else show()
  }, { signal })
  canvas.addEventListener('keydown', event => {
    if (!owns(event.target) || event.defaultPrevented) return
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return
    event.preventDefault()
    if (!open || event.repeat) return
    const rect = event.target.getBoundingClientRect()
    open(event.target, rect.left, rect.bottom)
  }, { signal })
  if (!open) return

  canvas.addEventListener('mousedown', event => {
    if (!owns(event.target)) return
    dragged = false
    press = event.button === 2 ? { x: event.clientX, y: event.clientY } : undefined
  }, { signal })
  const track = (event: MouseEvent) => {
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) >= 4) dragged = true
  }
  window.addEventListener('mousemove', track, { signal })
  window.addEventListener('mouseup', event => {
    if (!press || event.button !== 2) return
    track(event)
    const { pending } = press
    press = undefined
    if (!dragged) pending?.()
  }, { signal })
  window.addEventListener('blur', () => { press = undefined }, { signal })
}
