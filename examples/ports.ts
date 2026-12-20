import { Diagram, type DiagramPort, type Edge, type EdgePorts, type IEdge, type IVertex, type Vertex } from '@avensio/diagrams'
import { selectionActions } from './selectionActions.js'
import './ports.css'

type Card = Vertex<DiagramPort[]>

function renderCard(vertex: Card, vertical: boolean) {
  const card = document.createElement('article')
  card.className = 'photo-card'
  const heading = document.createElement('strong')
  heading.textContent = vertex.title
  card.append(heading)
  for (const direction of ['input', 'output'] as const) {
    const side = (vertex.data ?? []).filter(port => port.direction === direction)
    side.forEach((port, index) => {
      const label = document.createElement('span')
      label.className = direction
      label.style[vertical ? 'left' : 'top'] = (100 * (index + 1) / (side.length + 1)) + '%'
      label.textContent = port.label ?? port.id
      card.append(label)
    })
  }
  return card
}

export function showPorts(host: HTMLElement) {
  const vertical = host.clientWidth < 680
  const endpoints = new Map<Edge<DiagramPort[]>, EdgePorts>()
  let traced: Card | undefined
  const diagram: Diagram<DiagramPort[]> = new Diagram<DiagramPort[]>(host, {
    keyboardNavigation: true,
    layout: () => vertical ? { width: 160, height: 96 } : { width: 168, height: 118 },
    renderNode: vertex => renderCard(vertex, vertical),
    ports: vertex => vertex.data ?? [],
    edgePorts: edge => endpoints.get(edge),
    validateConnection({ from, to }) {
      if (from.port.type !== to.port.type) return `This input requires ${to.port.type}.`
      const existing = incoming(to.vertex, to.port.id)
      if (existing?.from === from.vertex && endpoints.get(existing)?.from === from.port.id) return 'Already connected.'
      return true
    },
    onConnect({ from, to }) {
      const previous = incoming(to.vertex, to.port.id)
      if (previous) {
        graph.removeEdge(previous)
        endpoints.delete(previous)
      }
      connect(from.vertex, from.port.id, to.vertex, to.port.id)
      if (traced) trace(traced)
    },
    onSelect(vertex) { trace(vertex === traced ? undefined : vertex) },
    onSelectionChange(selection) {
      if (selection.size !== 1 || !traced || !selection.has(traced)) trace(undefined)
    },
    selectionContextMenu: vertices => selectionActions(diagram, vertices),
  })
  const { graph } = diagram

  function incoming(vertex: Card, input: string) {
    return [...graph.edges].find(edge => edge.to === vertex && endpoints.get(edge)?.to === input)
  }

  function connect(from: Card, output: string, to: Card, input: string, title = '') {
    const edge = graph.createEdge(from, to, title)
    endpoints.set(edge, { from: output, to: input })
  }

  function trace(vertex?: Card) {
    traced = vertex
    if (!vertex) return diagram.clearHighlight()
    const upstream = new Set<IVertex<DiagramPort[]>>([vertex])
    const edges = new Set<IEdge<DiagramPort[]>>()
    for (const current of upstream) {
      for (const edge of current.incomingEdges ?? []) {
        upstream.add(edge.from)
        edges.add(edge)
      }
    }
    diagram.setHighlight({ vertices: upstream, edges })
  }

  function add(title: string, ...ports: DiagramPort[]) {
    const card = graph.createVertex(title, undefined, ports)
    graph.addVertex(card)
    return card
  }
  const input = (id: string, label: string, type: string): DiagramPort => ({ id, label, type, direction: 'input' })
  const output = (id: string, label: string, type: string): DiagramPort => ({ id, label, type, direction: 'output' })
  const photo = add('Photo', output('src', 'Source', 'a photo'), output('file', 'File', 'a file'))
  const crop = add('Crop', input('src', 'Source', 'a photo'), output('out', 'Result', 'an image'))
  const tint = add('Tint', input('src', 'Source', 'a photo'), output('out', 'Result', 'an image'))
  const compare = add('Compare', input('a', 'Left', 'an image'), input('b', 'Right', 'an image'), output('pair', 'Pair', 'a pair'))
  const save = add('Export', input('pair', 'Pair', 'a pair'), input('file', 'Original', 'a file'))
  connect(photo, 'src', crop, 'src')
  connect(photo, 'src', tint, 'src')
  connect(crop, 'out', compare, 'a')
  connect(tint, 'out', compare, 'b')
  connect(compare, 'pair', save, 'pair')
  connect(photo, 'file', save, 'file', vertical ? 'File' : 'Keep original')

  diagram.svg.classList.toggle('vertical', vertical)
  diagram.arrangeLayered(vertical ? { direction: 'down', spacingX: 24, spacingY: 56 } : { spacingX: 76, spacingY: 40 })
  diagram.enableViewport()
  diagram.enableDragging()
  diagram.select(compare)
  return diagram
}
