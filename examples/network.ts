import { Diagram, type DiagramGroup, type Vertex } from '@avensio/diagrams'
import { selectionActions } from './selectionActions.js'
import './network.css'

type Service = { detail: string, column: number, row: number }
const groups: DiagramGroup[] = [
  { id: 'apps', label: 'Clients' },
  { id: 'api', label: 'Services' },
  { id: 'data', label: 'Storage' },
]

function render(service: Vertex<Service>) {
  const panel = document.createElement('article')
  panel.className = 'network-card'
  const title = document.createElement('strong')
  title.textContent = service.title
  const detail = document.createElement('small')
  detail.textContent = service.data?.detail ?? ''
  panel.append(title, detail)
  return panel
}

export function showNetwork(host: HTMLElement) {
  const compact = host.clientWidth < 750
  host.classList.toggle('stacked', compact)
  const width = compact ? 146 : 196
  const diagram: Diagram<Service> = new Diagram<Service>(host, {
    schema: {
      nodes: {
        client: { render, width, height: 82, className: 'client' },
        service: { render, width, height: 82, className: 'service' },
        store: { render, width, height: 82, className: 'store' },
      },
      edges: {
        session: { start: 'arrow', end: 'arrow', className: 'session' },
        job: { start: 'circle', end: 'arrow', className: 'job' },
        volume: { directed: false, className: 'volume' },
      },
    },
    nodeGroup: v => groups[v.data!.column],
    layout(vertex) {
      const { column, row } = vertex.data!
      return compact ? { x: 230 * row, y: 210 * column } : { x: 340 * column, y: 196 * row }
    },
    keyboardNavigation: true,
    onSelectionChange(selected) {
      if (selected.size !== 1) return diagram.clearHighlight()
      const vertex = [...selected][0]
      diagram.setHighlight({ vertices: vertex.getNeighbours(), edges: vertex.getAllEdges() })
    },
    contextMenu(target) {
      if (target.kind === 'vertex') return [{
        kind: 'action', label: 'Select this group',
        handler: () => diagram.selectMany([...diagram.graph.vertices].filter(v => v.type === target.vertex.type)),
      }]
      return [{ kind: 'action', label: 'Restore columns', handler: restore }]
    },
    selectionContextMenu: vertices => selectionActions(diagram, vertices),
  })
  function add(column: number, row: number, title: string, detail: string) {
    return diagram.addNode({ type: ['client', 'service', 'store'][column], title, data: { column, row, detail } })
  }
  const editor = add(0, 0, 'Editor', 'Design canvas')
  const browser = add(0, 1, 'Gallery', 'Asset browser')
  const api = add(1, 0, 'Project API', 'Collaboration')
  const worker = add(1, 1, 'Preview', 'Image worker')
  const db = add(2, 0, 'Database', 'Project history')
  const files = add(2, 1, 'Media', 'Shared volume')
  diagram.connect(editor, api, { type: 'session', title: 'Sync' })
  diagram.connect(api, db, { title: 'Save' })
  diagram.connect(api, worker, { type: 'job', title: 'Jobs' })
  diagram.connect(browser, worker, { title: 'Resize' })
  diagram.connect(worker, files, { type: 'volume', title: 'Mount' })

  function restore() {
    diagram.resetLayout()
    diagram.fitToContent(20)
  }
  diagram.render()
  diagram.enableViewport()
  restore()
  diagram.enableDragging()
  diagram.mountControls({ padding: 20, actions: { reset: restore }, labels: { reset: 'Restore columns' } })
  return diagram
}
