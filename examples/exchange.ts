import { Diagram } from '@avensio/diagrams'
import { DiagramIO, downloadDiagram, type DiagramImport } from '@avensio/diagrams/io'
import template from './exchange.html?raw'
import './exchange.css'

const sample = `digraph Launch {
  "Release" -> "Preview" [label="Today"]
  "Release" -> "Publish" [label="Friday"]
  "Preview" -> "Review copy"
  "Preview" -> "Check links"
  "Publish" -> "Announce"
}`

/** One document at a time. Parse and render the replacement before disposing the previous view. */
export function showExchange(host: HTMLElement) {
  const lifecycle = new AbortController()
  host.classList.add('exchange-demo')
  // Only the bundled template is markup. Imported source stays in text fields.
  host.innerHTML = template
  const io = new DiagramIO()
  const source = host.querySelector<HTMLTextAreaElement>('#exchange-text')!
  const format = host.querySelector<HTMLSelectElement>('#exchange-format')!
  const page = host.querySelector<HTMLInputElement>('#exchange-page')!
  const file = host.querySelector<HTMLInputElement>('#exchange-file')!
  const stage = host.querySelector<HTMLElement>('#exchange-stage')!
  const count = host.querySelector<HTMLElement>('#exchange-count')!
  const status = host.querySelector<HTMLOutputElement>('#exchange-status')!
  const button = (action: string) => host.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)!
  const suffixes = io.formats.filter(f => f.read).flatMap(f => f.extensions.map(ext => '.' + ext))
  file.accept = [...new Set(suffixes)].join(',')
  for (const f of io.formats) if (f.write || f.writeView) format.add(new Option(f.name, f.id))
  format.value = 'svg'
  let diagram: Diagram
  let revision = 0

  function report(message: string, error = false) {
    status.value = message
    status.classList.toggle('exchange-error', error)
  }

  function updateCount() {
    count.textContent = `${diagram.graph.vertices.size} nodes · ${diagram.edgesGroup.childElementCount} edges`
  }

  function arrange(view: Diagram) {
    const narrow = stage.clientWidth < 520
    view.arrangeLayered({ direction: narrow ? 'down' : 'right', spacingX: narrow ? 16 : 104, spacingY: 72 })
    view.fitToContent()
  }

  function mount(result: DiagramImport) {
    const { graph, layout } = result
    const next = document.createElement('div')
    const width = stage.clientWidth < 520 ? 110 : 144
    const view = new Diagram(next, graph, {
      ...result,
      layout: vertex => ({ width, ...layout(vertex) }),
      nodeClass: vertex => vertex.indeg() === 0 ? 'exchange-root' : '',
    })
    try {
      view.enableViewport()
      view.enableEditing({ onChange: () => { updateCount(); report('Edited. Export to capture your changes.') } })
      const points = [...graph.vertices].map(v => v.point).filter(Boolean)
      // Some producers use (0, 0) as a placeholder for every node.
      const stacked = points.length > 1 && points.length === graph.vertices.size
        && points.every(p => p.x === points[0].x && p.y === points[0].y)
      if (result.format.id !== 'svg' && (!points.length || stacked)) arrange(view)
    } catch (error) {
      view.dispose()
      throw error
    }
    diagram?.dispose()
    diagram = view
    stage.replaceChildren(next)
    if (!result.initialViewBox) diagram.fitToContent()
    updateCount()
  }

  async function load(input: File | string) {
    const current = ++revision
    try {
      const options = { page: page.valueAsNumber - 1 }
      const result = await (typeof input === 'string' ? io.read(input, options) : io.readFile(input, options))
      const text = typeof input === 'string' ? input : await input.text()
      if (current !== revision) return
      mount(result)
      source.value = text
      report([`Opened ${result.format.name}.`, ...result.warnings].join(' '))
    } catch (error) {
      if (current === revision) report(String(error), true)
    }
  }

  async function save(download: boolean) {
    try {
      const result = await io.write(diagram, format.value)
      if (download) downloadDiagram(result)
      else {
        source.value = result.text
        page.value = '1'
      }
      const tip = result.format.id === 'svg'
        ? download ? 'Open the SVG here to keep editing.' : 'Import this SVG to keep editing.'
        : ''
      report([`${download ? 'Downloaded' : 'Showing'} ${result.format.name}.`, tip, ...result.warnings].filter(Boolean).join(' '))
    } catch (error) { report(String(error), true) }
  }

  function reset() {
    page.value = '1'
    return load(sample)
  }
  button('read').onclick = () => load(source.value)
  button('open').onclick = () => file.click()
  button('sample').onclick = reset
  button('arrange').onclick = () => arrange(diagram)
  button('fit').onclick = () => diagram.fitToContent()
  button('write').onclick = () => save(false)
  button('save').onclick = () => save(true)
  file.onchange = () => {
    const selected = file.files?.[0]
    if (selected) void load(selected)
    file.value = ''
  }
  host.addEventListener('dragover', event => {
    if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
  }, { signal: lifecycle.signal })
  host.addEventListener('drop', event => {
    const dropped = event.dataTransfer?.files[0]
    if (!dropped) return
    event.preventDefault()
    void load(dropped)
  }, { signal: lifecycle.signal })
  void reset()
  return {
    dispose() {
      revision++
      lifecycle.abort()
      diagram?.dispose()
      host.replaceChildren()
    },
  }
}
