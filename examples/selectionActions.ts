import type { ContextMenuItem, Diagram, IVertex } from '@avensio/diagrams'

/** Offer a connection action only when both ends belong to the selection. */
export function selectionActions<Data>(diagram: Diagram<Data>, vertices: ReadonlySet<IVertex<Data>>) {
  const edges = [...diagram.graph.edges].filter(edge => vertices.has(edge.from) && vertices.has(edge.to))
  const items: ContextMenuItem[] = []
  if (edges.length) {
    items.push({
      kind: 'action',
      label: edges.length === 1 ? 'Highlight connection' : `Highlight ${edges.length} connections`,
      handler: () => diagram.setHighlight({ vertices, edges }),
    })
  }
  items.push({ kind: 'action', label: 'Clear selection', handler: () => diagram.select(null) })
  return items
}
