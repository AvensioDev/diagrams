import { Edge, Graph } from '@avensio/graph'
import { Diagram } from '@avensio/diagrams'
import './workflow.css'

export function showWorkflow(host: HTMLElement) {
  const graph = new Graph<{ team: string }>()
  const steps = [
    graph.createVertex('Anfrage erfassen', undefined, { team: 'Service' }),
    graph.createVertex('Angebot prüfen', undefined, { team: 'Vertrieb' }),
    graph.createVertex('Freigabe erteilen', undefined, { team: 'Leitung' }),
  ]
  for (const step of steps) graph.addVertex(step)
  graph.createEdge(steps[0], steps[1], '2 Tage später')
  graph.createEdge(steps[1], steps[2], 'Nach Prüfung')

  const diagram = new Diagram(host, graph, {
    layout: vertex => ({ x: 0, y: steps.indexOf(vertex) * 156, width: 248, height: 74 }),
    renderNode(vertex) {
      const card = document.createElement('article')
      card.className = 'workflow-card'
      const team = document.createElement('small')
      team.textContent = vertex.data?.team ?? ''
      const title = document.createElement('strong')
      title.textContent = vertex.title
      card.append(team, title)
      return card
    },
    edgeAction: {
      label: 'Schritt einfügen',
      run(edge) {
        const step = graph.createVertex('Zwischenprüfung', undefined, { team: 'Qualität' })
        steps.splice(steps.findIndex(vertex => vertex.uuid === edge.to.uuid), 0, step)
        graph.removeEdge(edge)
        graph.addVertex(step)
        graph.addEdge(new Edge({ from: edge.from, to: step, title: edge.title }))
        graph.addEdge(new Edge({ from: step, to: edge.to, title: 'Danach' }))
        diagram.render()
        diagram.select(step)
        diagram.getNode(step.uuid)?.group.focus()
      },
    },
  })
  return diagram
}
