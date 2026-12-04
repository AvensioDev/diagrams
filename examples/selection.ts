import { Graph } from '@avensio/graph'
import { Diagram } from '@avensio/diagrams'

export function showSelection(host: HTMLElement, output: HTMLOutputElement) {
  const graph = new Graph()
  const request = graph.createVertex('Anfrage\neingegangen')
  const review = graph.createVertex('Prüfung')
  graph.addVertex(request)
  graph.addVertex(review)
  graph.createEdge(request, review, '2 Tage später')
  return new Diagram(host, graph, {
    onSelect(vertex) { output.value = vertex.title },
  })
}
