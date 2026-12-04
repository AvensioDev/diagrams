import { Diagram, VertexEmitter, type Edge, type Vertex } from '@avensio/diagrams'
import './workflow.css'

interface Step {
  kind: 'task' | 'approval'
  team: string
}

function card(kind: string, team: string, title: string) {
  const element = document.createElement('article')
  element.className = 'workflow-card workflow-' + kind
  const owner = document.createElement('small')
  owner.textContent = team
  const heading = document.createElement('strong')
  heading.textContent = title
  element.append(owner, heading)
  return element
}

export function showWorkflow(host: HTMLElement) {
  const steps: Vertex<Step>[] = []
  const cards = new VertexEmitter<Step, HTMLElement>()
  cards.register({
    match: node => node.data?.kind === 'approval',
    render: node => card('approval', 'Approval · ' + node.data?.team, node.title ?? ''),
    priority: 1,
  })
  cards.register({
    match: () => true,
    render: node => card('task', node.data?.team ?? '', node.title ?? ''),
  })

  const diagram = new Diagram<Step>(host, {
    layout: vertex => ({ x: 0, y: steps.indexOf(vertex) * 156, width: 248, height: 74 }),
    renderNode: cards,
    edgeAction: { label: 'Insert step', run: insertStep },
    contextMenu(target) {
      return target.kind === 'edge'
        ? [{ kind: 'action', label: 'Insert step', handler: () => insertStep(target.edge) }]
        : []
    },
  })

  function insertStep(edge: Edge<Step>) {
    const index = steps.findIndex(vertex => vertex.uuid === edge.to.uuid)
    const step = graph.createVertex('Quality check', undefined, { kind: 'task', team: 'Quality' })
    const previous = steps[index - 1], next = steps[index]
    graph.removeEdge(edge)
    graph.addVertex(step)
    steps.splice(index, 0, step)
    graph.createEdge(previous, step, edge.title)
    graph.createEdge(step, next, 'Then')
    diagram.render()
    diagram.select(step)
    diagram.getNode(step.uuid)?.group.focus()
  }

  const { graph } = diagram
  steps.push(
    graph.createVertex('Record request', undefined, { kind: 'task', team: 'Service' }),
    graph.createVertex('Review offer', undefined, { kind: 'task', team: 'Sales' }),
    graph.createVertex('Approve offer', undefined, { kind: 'approval', team: 'Management' }),
  )
  for (const step of steps) graph.addVertex(step)
  graph.createEdge(steps[0], steps[1], '2 days later')
  graph.createEdge(steps[1], steps[2], 'After review')
  return diagram
}
