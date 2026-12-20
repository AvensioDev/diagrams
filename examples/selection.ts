import { ContextMenu, Diagram, type ContextMenuItem, type LayoutDirection, type Vertex } from '@avensio/diagrams'
import { selectionActions } from './selectionActions.js'

const directions: [LayoutDirection, string][] = [['left', '←'], ['up', '↑'], ['down', '↓'], ['right', '→']]

export function showSelection(host: HTMLElement, output: HTMLOutputElement, menuButton: HTMLButtonElement) {
  const menu = new ContextMenu()
  const diagram: Diagram = new Diagram(host, {
    layout: () => ({ width: host.clientWidth < 560 ? 118 : 144 }),
    nodeClass: vertex => vertex.indeg() === 0 ? 'request-root' : '',
    onSelectionChange(vertices) {
      diagram.clearHighlight()
      menuButton.textContent = vertices.size > 1 ? 'Selection menu' : 'Layout menu'
      output.value = Array.from(vertices, vertex => vertex.title.replace(/\s+/g, ' ')).join(', ') || 'None'
    },
    contextMenu(target) {
      if (target.kind === 'edge') return []
      return layoutMenu(target.kind === 'vertex' ? target.vertex : undefined)
    },
    selectionContextMenu: vertices => selectionActions(diagram, vertices),
  })

  const { graph } = diagram
  const request = graph.createVertex('Request\nreceived')
  const review = graph.createVertex('Review')
  const archive = graph.createVertex('File a copy')
  const approve = graph.createVertex('Approve request')
  const clarify = graph.createVertex('Ask for details')
  for (const vertex of [request, review, archive, approve, clarify]) graph.addVertex(vertex)
  graph.createEdge(request, review, '2 days later')
  graph.createEdge(request, archive, 'Immediately')
  graph.createEdge(review, approve, 'Valid')
  graph.createEdge(review, clarify, 'Unclear')

  function arrangeTree(layout: 'radial' | 'down') {
    diagram.arrangeHierarchy(request, layout === 'radial'
      ? { strategy: 'radial' }
      : { direction: 'down', spacingX: host.clientWidth < 560 ? 18 : 154, spacingY: 116 })
    diagram.fitToContent()
  }

  function layoutMenu(vertex?: Vertex) {
    const items: ContextMenuItem[] = []
    if (vertex && vertex.outdeg() > 0) {
      items.push({
        kind: 'group', label: 'Arrange this branch',
        subActions: directions.map(([direction, arrow]) => ({
          label: 'Arrange branch ' + direction, icon: arrow, closeOnSelect: true,
          handler() {
            if (direction === 'left' || direction === 'right') {
              // Leave room between the two outcomes for the adjacent archive card.
              diagram.arrangeHierarchy(vertex, { direction, spacingY: 108 })
            } else {
              diagram.arrangeDescendants(direction)
            }
            diagram.fitToContent()
          },
        })),
      })
    }
    items.push(
      { kind: 'action', label: 'Show radial tree', handler: () => arrangeTree('radial') },
      { kind: 'action', label: 'Restore top-down tree', handler: () => arrangeTree('down') },
    )
    if (vertex) items.push({
      kind: 'action', label: 'Show node ID',
      handler: () => { output.value = vertex.title.replace(/\s+/g, ' ') + ' · ' + vertex.uuid },
    })
    menu.setItems(items)
    return menu
  }

  function openLayoutMenu() {
    const selected = diagram.selectedVertices
    if (selected.size > 1) menu.setItems(selectionActions(diagram, selected))
    else layoutMenu(selected.values().next().value)
    const { left, bottom } = menuButton.getBoundingClientRect()
    menu.show(left, bottom + 4, menuButton)
  }

  arrangeTree('down')
  diagram.select(request)
  diagram.enableViewport()
  diagram.enableDragging()
  menuButton.addEventListener('click', openLayoutMenu)
  return {
    dispose() {
      menuButton.removeEventListener('click', openLayoutMenu)
      menu.close()
      diagram.dispose()
    },
  }
}
