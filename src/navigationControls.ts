import type { DiagramControlOptions } from './controls.js'
import type { GraphHit } from './navigation.js'
import { svg } from './svg.js'

export function navigationControls(canvas: SVGSVGElement, root: HTMLElement, options: DiagramControlOptions,
  signal: AbortSignal, notify: (message: string) => void) {
  const nav = options.navigation!
  const router = nav.navigator
  const labels = options.labels ?? {}
  const trail = document.createElement('nav')
  trail.className = 'av-graph-history av-control-panel'
  const popup = document.createElement('div')
  popup.className = 'av-graph-links av-control-panel'
  let request: AbortController | undefined
  let anchor: SVGElement | undefined
  const offsets: number[] = []
  function dismiss() {
    request?.abort()
    popup.remove()
    anchor?.setAttribute('aria-expanded', 'false')
    anchor = undefined
  }
  function error(e: unknown) {
    if (!signal.aborted) notify(e instanceof Error ? e.message : String(e))
  }
  function open(hit: GraphHit | number) {
    dismiss()
    router.open(nav, hit).catch(error)
  }
  function button(text: string, title: string, click: () => void, disabled = false) {
    const b = document.createElement('button')
    b.type = 'button'
    b.title = title
    b.setAttribute('aria-label', title)
    b.textContent = text
    b.disabled = disabled || router.busy
    b.onclick = click
    return b
  }
  function history() {
    const hits = router.history
    const i = router.index
    if (!hits.length || hits[i]?.target.graphId !== nav.current()?.target.graphId) return trail.remove()
    trail.replaceChildren(button('←', labels.back ?? 'Back', () => open(i - 1), i <= 0),
      button('→', labels.forward ?? 'Forward', () => open(i + 1), i >= hits.length - 1))
    hits.slice(0, i + 1).forEach((hit, j) => {
      const crumb = button(hit.graphLabel, hit.graphLabel + ' · ' + hit.label, () => open(j), j === i)
      if (j === i) crumb.setAttribute('aria-current', 'location')
      trail.append(crumb)
    })
    root.prepend(trail)
    trail.scrollLeft = trail.scrollWidth
  }
  async function show(element: SVGElement, id: string, offset = 0) {
    dismiss()
    anchor = element
    anchor.setAttribute('aria-expanded', 'true')
    if (!offset) offsets.length = 0
    const controller = request = new AbortController()
    popup.textContent = '…'
    root.append(popup)
    try {
      const local = nav.references?.get(id)
      const page = local ? { items: local.slice(offset, offset + 10), total: local.length }
        : await nav.links!(id, offset, controller.signal)
      if (controller.signal.aborted) return
      popup.replaceChildren()
      for (const hit of page.items) {
        const name = hit.kind === 'graph' ? hit.graphLabel : hit.graphLabel + ' · ' + hit.label
        popup.append(button(name, name, () => open(hit)))
      }
      if (!page.items.length) popup.textContent = labels.noMatches ?? 'No matches'
      const end = offset + page.items.length
      if (offset) popup.append(button('↑', labels.previous ?? 'Previous', () => show(element, id, offsets.pop() ?? 0)))
      if (end > offset && end < page.total) popup.append(button('↓', labels.next ?? 'Next', () => {
        offsets.push(offset)
        return show(element, id, end)
      }))
      popup.querySelector('button')?.focus({ preventScroll: true })
    } catch (e) {
      if (!controller.signal.aborted) { dismiss(); error(e) }
    }
  }
  function refresh() {
    if (anchor && !canvas.contains(anchor)) dismiss()
    history()
    if (!nav.links && !nav.references) return
    for (const node of canvas.querySelectorAll<SVGGElement>('.av-node[data-vertex]')) {
      if (node.closest('svg.av-diagram') !== canvas) continue
      const id = node.dataset.vertex!
      let badge = node.querySelector<SVGGElement>(':scope > .av-graph-link')
      if (!(nav.references?.get(id)?.length ?? (nav.links && nav.hasLinks?.(id)))) {
        if (badge && badge === anchor) dismiss()
        badge?.remove()
        continue
      }
      const rect = node.querySelector(':scope > .av-card')!
      if (!badge) {
        const icon = svg('g', { class: 'av-graph-link', 'data-diagram-interactive': '', role: 'button',
          tabindex: 0, 'aria-expanded': 'false', 'aria-label': (labels.links ?? 'Linked graphs') + ' · ' + (node.getAttribute('aria-label') || id) })
        const title = svg('title')
        title.textContent = labels.links ?? 'Linked graphs'
        icon.append(title, svg('circle', { r: 11 }), svg('path', { d: 'M-5 5L5 -5M-3 -5H5V3', fill: 'none', stroke: 'currentColor', 'stroke-width': 2 }))
        const activate = (e: Event) => {
          e.preventDefault()
          e.stopPropagation()
          if (icon === anchor && popup.parentElement) dismiss()
          else void show(icon, id)
        }
        icon.addEventListener('pointerdown', e => e.stopPropagation())
        icon.addEventListener('click', activate)
        icon.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') activate(e) })
        node.append(icon)
        badge = icon
      }
      badge.setAttribute('transform', 'translate(' + (Number(rect.getAttribute('x')) + Number(rect.getAttribute('width')) - 4) + ' ' + (Number(rect.getAttribute('y')) + 4) + ')')
    }
  }
  popup.onkeydown = e => {
    e.stopPropagation()
    if (e.key === 'Escape') { anchor?.focus({ preventScroll: true }); dismiss() }
  }
  document.addEventListener('pointerdown', e => {
    if (e.target instanceof Node && !popup.contains(e.target) && !anchor?.contains(e.target)) dismiss()
  }, { signal })
  const off = router.subscribe(event => {
    if (event.type === 'reset' || event.type === 'start') dismiss()
    history()
  })
  canvas.addEventListener('av-navigation-refresh', refresh, { signal })
  signal.addEventListener('abort', () => {
    off()
    dismiss()
    canvas.querySelectorAll('.av-graph-link').forEach(el => { if (el.closest('svg.av-diagram') === canvas) el.remove() })
  })
  refresh()
  return open
}
