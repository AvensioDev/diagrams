import { Diagram, type DiagramPort, type LayoutDirection } from '@avensio/diagrams'
import { selectionActions } from './selectionActions.js'
import './loop.css'

export function showLoop(host: HTMLElement) {
  const controls = document.createElement('div')
  controls.className = 'loop-controls'
  const label = document.createElement('label')
  const direction = document.createElement('select')
  const directions: LayoutDirection[] = ['right', 'down', 'left', 'up']
  for (const name of directions) direction.add(new Option(name, name))
  direction.value = host.clientWidth < 660 ? 'down' : 'right'
  label.append('Direction ', direction)
  const select = document.createElement('button')
  select.type = 'button'
  select.textContent = 'Select loop'
  controls.append(label, select)
  host.append(controls)

  const diagram: Diagram = new Diagram(host, {
    keyboardNavigation: true,
    layout: () => ({ width: 156, height: 84 }),
    ports(vertex): DiagramPort[] {
      const ports: DiagramPort[] = [{ id: 'in', direction: 'input', label: 'Receive' }]
      if (vertex === review) ports.push({ id: 'changes', direction: 'output', label: 'Request changes' })
      if (vertex !== publish) ports.push({ id: 'out', direction: 'output', label: 'Continue' })
      return ports
    },
    edgePorts: edge => ({ from: edge === revise ? 'changes' : 'out', to: 'in' }),
    edgeClass: edge => edge === revise ? 'revision' : '',
    onSelectionChange: () => diagram.clearHighlight(),
    selectionContextMenu: vertices => selectionActions(diagram, vertices),
  })
  const { graph } = diagram
  const draft = graph.createVertex('Draft')
  const review = graph.createVertex('Review')
  const publish = graph.createVertex('Publish')
  for (const vertex of [draft, review, publish]) graph.addVertex(vertex)
  graph.createEdge(draft, review, 'Submit')
  graph.createEdge(review, publish, 'Approve')
  const revise = graph.createEdge(review, draft, 'Needs edits')

  function arrange() {
    const flow = directions[direction.selectedIndex]
    diagram.svg.classList.toggle('vertical', flow === 'down' || flow === 'up')
    diagram.arrangeLayered({ direction: flow, spacingX: 128, spacingY: 88 })
    diagram.fitToContent()
  }

  arrange()
  diagram.enableViewport()
  diagram.enableDragging()
  direction.addEventListener('change', arrange)
  select.addEventListener('click', () => {
    diagram.selectMany([draft, review])
    diagram.getNode(review.uuid)?.group.focus()
  })
  return { dispose() { controls.remove(); diagram.dispose() } }
}
