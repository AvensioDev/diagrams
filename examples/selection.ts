import { Diagram } from '@avensio/diagrams'

export function showSelection(host: HTMLElement, output: HTMLOutputElement) {
  const diagram = new Diagram(host, {
    onSelect(vertex) { output.value = vertex.title },
    contextMenu(target) {
      if (target.kind !== 'vertex') return []
      return [{
        kind: 'action', label: 'Show node ID',
        handler: () => { output.value = target.vertex.uuid },
      }]
    },
  })
  const { graph } = diagram
  const request = graph.createVertex('Request\nreceived')
  const review = graph.createVertex('Review')
  graph.addVertex(request)
  graph.addVertex(review)
  graph.createEdge(request, review, '2 days later')
  diagram.render()
  diagram.enableViewport()
  return diagram
}
