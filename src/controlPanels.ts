import { navigationControls } from './navigationControls.js'
import type { GraphHit } from './navigation.js'
import type { DiagramControl, DiagramControlOptions } from './controls.js'
import type { LayoutDirection } from './layout.js'
import type { DiagramViewport } from './viewport.js'

export interface SearchItem {
  kind: 'node' | 'edge'
  id: string
  label: string
  text: string
  focus(activate: boolean): void
}

export interface ControlTarget {
  svg: SVGSVGElement
  viewport: DiagramViewport
  fitToContent(padding?: number): void
  items(): Iterable<SearchItem>
  layout(direction?: LayoutDirection): void
  clearMatch(): void
}

type Panel = 'search' | 'hierarchy'
const directions = { right: 'Left to right', down: 'Top to bottom', left: 'Right to left', up: 'Bottom to top' }

export function controlPanels(host: HTMLElement, root: HTMLElement, view: ControlTarget,
  options: DiagramControlOptions, signal: AbortSignal, notify: (message: string) => void) {
  const labels = options.labels ?? {}
  const buttons = new Map<DiagramControl, HTMLButtonElement>()
  const panel = document.createElement('div')
  panel.className = 'av-control-panel'
  let active: Panel | undefined
  let query = ''
  const navigation = options.navigation
  const open = navigation && navigationControls(view.svg, root, options, signal, notify)
  let cancel: (() => void) | undefined
  let scope: 'view' | 'graph' | 'linked' = 'view'
  let observer: ResizeObserver | undefined

  function syncFullscreen() {
    const button = buttons.get('fullscreen')
    if (!button) return
    const full = document.fullscreenElement === host
    button.title = full ? labels.exitFullscreen ?? 'Exit full screen' : labels.fullscreen ?? 'Full screen'
    button.setAttribute('aria-label', button.title)
    button.setAttribute('aria-pressed', String(full))
    button.querySelector('path')!.setAttribute('d', full
      ? 'M4 9h5V4 M15 4v5h5 M9 20v-5H4 M20 15h-5v5'
      : 'M9 4H4v5 M15 4h5v5 M4 15v5h5 M20 15v5h-5')
  }
  async function fullscreen() {
    close()
    try {
      if (document.fullscreenElement === host) await document.exitFullscreen()
      else await host.requestFullscreen()
    } catch {
      if (!signal.aborted) notify(labels.fullscreenError ?? 'Full screen is unavailable')
    }
  }

  function bind(id: DiagramControl, button: HTMLButtonElement) {
    buttons.set(id, button)
    if (id === 'fullscreen') {
      syncFullscreen()
      document.addEventListener('fullscreenchange', syncFullscreen, { signal })
    }
    if (id === 'search' || id === 'hierarchy') button.setAttribute('aria-expanded', 'false')
    if (id === 'hierarchy') button.setAttribute('aria-pressed', String(view.svg.hasAttribute('data-hierarchy')))
  }
  view.svg.addEventListener('av-navigation-refresh', () => {
    buttons.get('hierarchy')?.setAttribute('aria-pressed', String(view.svg.hasAttribute('data-hierarchy')))
  }, { signal })
  function close(focus = false) {
    if (!active) return
    const button = buttons.get(active)!
    active = undefined
    cancel?.()
    cancel = undefined
    observer?.disconnect()
    panel.remove()
    panel.replaceChildren()
    button.setAttribute('aria-expanded', 'false')
    if (focus) button.focus({ preventScroll: true })
  }

  // Prefer opening outwards, never over the pad or an opposite custom slot.
  function place() {
    if (!active) return
    const bounds = root.getBoundingClientRect()
    const anchor = buttons.get(active)!.getBoundingClientRect()
    const top = options.tools === 'topRight'
    const opposite = root.querySelector(top ? '[data-corner=topLeft]' : '[data-corner=bottomLeft]')
    const room = anchor.left - (opposite?.getBoundingClientRect().right ?? bounds.left) - 12
    const beside = room >= panel.offsetWidth
    panel.style.right = beside ? bounds.right - anchor.left + 6 + 'px' : '0'
    const row = buttons.get(active)!.closest('.av-control-buttons')!.getBoundingClientRect()
    const offset = top ? row.bottom - bounds.top : bounds.bottom - row.top
    const edge = top ? anchor.top - bounds.top : bounds.bottom - anchor.bottom
    const inset = beside ? edge : offset + 6
    panel.style[top ? 'top' : 'bottom'] = inset + 'px'
    panel.style.maxHeight = Math.max(0, bounds.height - inset) + 'px'
  }

  function action(label: string, run: () => void, text = label) {
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = text
    button.title = label
    button.addEventListener('click', run)
    return button
  }

  function hierarchy() {
    const current = view.svg.getAttribute('data-hierarchy')
    function choose(direction?: LayoutDirection) {
      close(true)
      view.layout(direction)
      buttons.get('hierarchy')!.setAttribute('aria-pressed', String(!!direction))
      if (options.onLayout) options.onLayout(direction)
      else view.fitToContent(options.padding)
    }
    for (const dir of Object.keys(directions) as LayoutDirection[]) {
      const label = labels[`layout-${dir}`] ?? directions[dir]
      const arrow = { right: '→', down: '↓', left: '←', up: '↑' }[dir]
      const button = action(label, () => choose(dir), arrow + ' ' + label)
      button.setAttribute('aria-label', label)
      button.setAttribute('aria-pressed', String(current === dir))
      panel.append(button)
    }
    panel.append(action(labels.original ?? 'Original layout', () => choose()))
    panel.querySelector('button')!.focus({ preventScroll: true })
  }

  function search() {
    const input = document.createElement('input')
    input.type = 'search'
    input.placeholder = buttons.get('search')!.title
    input.setAttribute('aria-label', input.placeholder)
    input.value = query
    const count = document.createElement('span')
    count.setAttribute('role', 'status')
    let matches: SearchItem[] = []
    let index = 0
    const prev = action(labels.previous ?? 'Previous match', () => move(-1), '‹')
    const next = action(labels.next ?? 'Next match', () => move(1), '›')
    prev.setAttribute('aria-label', prev.title)
    next.setAttribute('aria-label', next.title)
    const result = action('', activate)
    result.className = 'av-match'
    let remote: GraphHit | undefined
    let total = 0
    if (navigation?.search) {
      const field = document.createElement('select')
      field.setAttribute('aria-label', labels.scope ?? 'Search scope')
      for (const [value, label] of [['view', labels.view ?? 'Current view'], ['graph', labels.graph ?? 'Entire graph'], ['linked', labels.linked ?? 'Linked graphs']] as const)
        field.add(new Option(label, value, false, scope === value))
      field.onchange = () => {
        scope = field.value as typeof scope
        update()
        input.focus()
      }
      panel.append(field)
    }
    panel.append(input, prev, count, next, result)
    function request(offset: number) {
      cancel?.()
      remote = undefined
      prev.disabled = next.disabled = result.hidden = true
      count.textContent = '…'
      const controller = new AbortController()
      const timer = setTimeout(async () => {
        if (scope === 'view') return
        try {
          const page = await navigation!.search!(query.trim(), scope, offset, controller.signal)
          if (controller.signal.aborted) return
          index = page.offset
          total = page.total
          remote = page.items[0]
          count.textContent = remote ? (index + 1) + ' / ' + total : labels.noMatches ?? 'No matches'
          prev.disabled = next.disabled = total < 2
          if (remote) {
            result.hidden = false
            const kind = remote.kind === 'edge' ? labels.edge ?? 'Edge' : labels.node ?? 'Node'
            result.textContent = result.title = [remote.graphLabel, kind, remote.label].join(' · ')
          }
        } catch (e) {
          if (!controller.signal.aborted) { count.textContent = ''; notify(e instanceof Error ? e.message : String(e)) }
        }
      }, offset ? 0 : 140)
      cancel = () => { clearTimeout(timer); controller.abort() }
    }
    function move(delta: number) {
      if (scope !== 'view' && query.trim()) {
        if (!delta || remote) request(delta ? (index + total + delta) % total : 0)
        return
      }
      index = matches.length ? (index + matches.length + delta) % matches.length : 0
      const hit = matches[index]
      count.textContent = hit ? (index + 1) + ' / ' + matches.length : query.trim() ? labels.noMatches ?? 'No matches' : ''
      prev.disabled = next.disabled = matches.length < 2
      result.hidden = !hit
      result.textContent = result.title = hit ? (hit.kind === 'node' ? labels.node ?? 'Node' : labels.edge ?? 'Edge') + ' · ' + hit.label : ''
      if (delta) hit?.focus(false)
    }
    function update() {
      query = input.value
      const words = query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean)
      matches = []
      cancel?.()
      remote = undefined
      if (scope === 'view' && words.length) {
        for (const item of view.items()) {
          const value = (item.id + ' ' + item.label + ' ' + item.text).toLocaleLowerCase()
          if (words.every(word => value.includes(word))) matches.push(item)
        }
      }
      index = 0
      view.clearMatch()
      move(0)
    }
    function activate() {
      if (remote) {
        close(true)
        open?.(remote)
        return
      }
      const hit = matches[index]
      if (!hit) return
      close(true)
      hit.focus(true)
    }
    input.addEventListener('input', update)
    input.addEventListener('keydown', event => {
      if (event.isComposing) return
      if (event.key === 'Enter') activate()
      else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') move(event.key === 'ArrowDown' ? 1 : -1)
      else return
      event.preventDefault()
    })
    update()
    input.focus({ preventScroll: true })
    input.select()
  }

  function toggle(name: Panel) {
    const same = name === active
    close()
    if (same) return
    active = name
    buttons.get(name)!.setAttribute('aria-expanded', 'true')
    panel.dataset.panel = name
    root.append(panel)
    if (name === 'search') search()
    else hierarchy()
    place()
    if (typeof ResizeObserver !== 'undefined') {
      observer ??= new ResizeObserver(place)
      observer.observe(root)
      observer.observe(panel)
    }
  }
  panel.addEventListener('keydown', event => {
    event.stopPropagation()
    if (event.key === 'Escape') {
      event.preventDefault()
      close(true)
      view.clearMatch()
    }
  })
  document.addEventListener('pointerdown', event => {
    if (event.target instanceof Node && !panel.contains(event.target)) {
      if (active && !buttons.get(active)?.contains(event.target)) close()
      if (view.svg.contains(event.target)) view.clearMatch()
    }
  }, { signal, capture: true })
  signal.addEventListener('abort', () => {
    close()
    view.clearMatch()
  })
  return { bind, fullscreen, toggle }
}
