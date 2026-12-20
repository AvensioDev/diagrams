import type { LayoutDirection } from './layout.js'
import { controlPanels, type ControlTarget } from './controlPanels.js'
import { exportSvgString } from './export.js'
import { svg } from './svg.js'

export type DiagramControl = 'fit' | 'copy' | 'up' | 'left' | 'reset' | 'right' | 'down' | 'zoomIn' | 'zoomOut' | 'fullscreen' | 'hierarchy' | 'search'

const icons: Record<DiagramControl, [string, string]> = {
  fullscreen: ['Full screen', 'M9 4H4v5 M15 4h5v5 M4 15v5h5 M20 15v5h-5'],
  hierarchy: ['Hierarchy', 'M9 3h6v5H9z M3 16h6v5H3z M15 16h6v5h-6z M12 8v4 M6 16v-4h12v4'],
  search: ['Search nodes and edges', 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6'],
  fit: ['Fit diagram', 'M3 12h18 M8 7l-5 5 5 5 M16 7l5 5-5 5'],
  copy: ['Copy SVG', 'M9 3h12v12H9z M5 9H3v12h12v-2'],
  up: ['Pan up', 'M6 15l6-6 6 6'],
  left: ['Pan left', 'M15 6l-6 6 6 6'],
  reset: ['Reset view', 'M4 5v6h6 M4 11a8 8 0 1 1 1 6'],
  right: ['Pan right', 'M9 6l6 6-6 6'],
  down: ['Pan down', 'M6 9l6 6 6-6'],
  zoomIn: ['Zoom in', 'M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M17 17l4 4 M7 11h8 M11 7v8'],
  zoomOut: ['Zoom out', 'M19 11a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M17 17l4 4 M7 11h8'],
}

export type ControlCorner = 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight'
export type LegendItem = {
  label: string
  /** Any CSS color, including custom properties. Defaults to the label color. */
  color?: string
} & (
  | { line: 'solid' | 'dashed' | 'dotted', symbol?: never }
  | { symbol: 'circle' | 'square' | 'diamond', line?: never }
)

/** Declarative alternative to a custom HTML corner. Labels are plain text. */
export interface DiagramLegend {
  legend: readonly LegendItem[]
  label?: string
}

export type ControlSlot = HTMLElement | DiagramLegend | false | ((defaults: HTMLElement) => HTMLElement)

function renderLegend({ legend, label }: DiagramLegend) {
  const list = document.createElement('ul')
  list.className = 'av-legend'
  if (label) list.setAttribute('aria-label', label)
  for (const item of legend) {
    const row = document.createElement('li')
    const mark = document.createElement('span')
    mark.setAttribute('aria-hidden', 'true')
    if (item.line) {
      mark.className = 'av-legend-line'
      mark.style.borderTopStyle = item.line
    } else {
      mark.className = 'av-legend-symbol'
      mark.dataset.symbol = item.symbol
    }
    if (item.color) mark.style.color = item.color
    row.append(mark, item.label)
    list.append(row)
  }
  return list
}

export interface DiagramControlOptions {
  navigation?: import('./navigation.js').DiagramNavigation
  host?: HTMLElement
  /** Supply HTML, extend the default content or hide an entire corner. */
  slots?: Partial<Record<ControlCorner, ControlSlot>>
  /** Keep search at the left edge of the pad, or move both tools to the start of the top row. */
  tools?: 'bottomRight' | 'topRight'
  /** Include connections drawn in batches, outside the per-edge SVG layer. */
  extraEdges?: () => Iterable<{ id: string, source: string, target: string, label?: string }>
  /** Supplement node names and replace technical connection titles in the search results. */
  searchLabel?: (kind: 'node' | 'edge', id: string) => string | undefined
  /** Called after the preview changes. Defaults to fitting all visible content. */
  onLayout?: (direction?: LayoutDirection) => void
  labels?: Partial<Record<DiagramControl | LayoutDirectionLabel | 'original' | 'exitFullscreen' | 'fullscreenError'
    | 'noMatches' | 'previous' | 'next' | 'node' | 'edge' | 'back' | 'forward' | 'links' | 'scope' | 'view' | 'graph' | 'linked', string>>
  actions?: Partial<Record<DiagramControl, false | (() => void)>>
  padding?: number
}

type LayoutDirectionLabel = `layout-${LayoutDirection}`

/** Mount HTML controls outside the SVG so zooming never changes their hit area. */
export function mountControls(view: ControlTarget, options: DiagramControlOptions = {}) {
  const host = options.host ?? view.svg.parentElement
  if (!(host instanceof HTMLElement)) throw new TypeError('Controls require an HTML container')
  const original = host.style.position
  const positioned = !getComputedStyle(host).position || getComputedStyle(host).position === 'static'
  if (positioned) host.style.position = 'relative'
  const root = document.createElement('div')
  root.className = 'av-controls'
  const feedback = document.createElement('div')
  feedback.className = 'av-control-status'
  feedback.setAttribute('role', 'status')
  const events = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const { viewport } = view
  const reset = viewport.save()
  function pan(x: number, y: number) {
    const box = viewport.viewBox
    viewport.setViewBox({ ...box, minX: box.minX + box.width * x / 6, minY: box.minY + box.height * y / 6 })
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(exportSvgString(view.svg))
      feedback.textContent = 'SVG copied'
    } catch {
      feedback.textContent = 'Clipboard unavailable'
    }
    if (events.signal.aborted) return
    clearTimeout(timer)
    timer = setTimeout(() => { feedback.textContent = '' }, 2000)
  }
  const panels = controlPanels(host, root, view, options, events.signal, message => {
    feedback.textContent = message
    clearTimeout(timer)
    timer = setTimeout(() => { feedback.textContent = '' }, 3000)
  })
  const actions: Record<DiagramControl, () => void> = {
    up: () => pan(0, -1), left: () => pan(-1, 0), right: () => pan(1, 0), down: () => pan(0, 1),
    zoomIn: () => viewport.setZoomFactor(viewport.zoomFactor * 1.25),
    zoomOut: () => viewport.setZoomFactor(viewport.zoomFactor / 1.25),
    fit: () => view.fitToContent(options.padding),
    reset,
    copy,
    fullscreen: panels.fullscreen,
    hierarchy: () => panels.toggle('hierarchy'),
    search: () => panels.toggle('search'),
  }
  function corner(name: ControlCorner, controls: DiagramControl[]) {
    const slot = options.slots?.[name]
    if (slot === false) return
    const container = document.createElement('div')
    container.dataset.corner = name
    if (slot && typeof slot !== 'function') {
      if ('legend' in slot) {
        if (!slot.legend.length) return
        container.append(renderLegend(slot))
      } else container.append(slot)
      root.append(container)
      return
    }
    const defaults = document.createElement('div')
    defaults.className = 'av-control-buttons'
    for (const id of controls) {
      const action = options.actions?.[id] ?? actions[id]
      if (!action) continue
      const [label, path] = icons[id]
      const button = document.createElement('button')
      button.type = 'button'
      button.dataset.control = id
      button.title = options.labels?.[id] ?? label
      button.setAttribute('aria-label', button.title)
      const icon = svg('svg', { viewBox: '0 0 24 24', width: 20, height: 20, fill: 'none', stroke: 'currentColor',
        'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' })
      icon.append(svg('path', { d: path }))
      button.append(icon)
      button.addEventListener('click', action, { signal: events.signal })
      defaults.append(button)
      panels.bind(id, button)
    }
    if (!slot && !defaults.childElementCount) return
    container.append(slot ? slot(defaults) : defaults)
    root.append(container)
  }
  corner('topLeft', [])
  const tools: DiagramControl[] = options.tools === 'topRight' ? ['search', 'hierarchy'] : []
  corner('topRight', [...tools, 'fit', 'copy', 'fullscreen'])
  corner('bottomLeft', [])
  corner('bottomRight', tools.length
    ? ['up', 'zoomIn', 'left', 'reset', 'right', 'down', 'zoomOut']
    : ['hierarchy', 'up', 'zoomIn', 'left', 'reset', 'right', 'search', 'down', 'zoomOut'])
  root.append(feedback)
  host.append(root)
  return () => {
    if (events.signal.aborted) return
    events.abort()
    clearTimeout(timer)
    root.remove()
    if (positioned && host.style.position === 'relative') host.style.position = original
  }
}
