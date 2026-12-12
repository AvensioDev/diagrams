# API reference

## Create a diagram

Pass an HTML container or an SVG element to `new Diagram(host, options)`. Add vertices and edges through `diagram.graph`. To display a graph your application already owns, pass it as the second argument to `new Diagram(host, graph, options)`.

## Cards, connections and interaction

| Option | Use |
| --- | --- |
| `layout(vertex, index)` | Return any of `x`, `y`, `width` and `height` in SVG units. Coordinates describe the top-left corner. The fallback uses the vertex point or stacks the nodes vertically. |
| `nodeTitle(vertex)` | Supply a plain-text display and accessible name. Default titles wrap and preserve line breaks. |
| `renderNode(vertex)` | Return an HTML element, or supply a `VertexEmitter<Data, HTMLElement>` with registered match/render pairs. The first matching renderer wins, in ascending priority order. An undefined result uses the SVG title. Size the card with `layout` and import its CSS in the application. |
| `onSelect(vertex)` | Receive the selected graph vertex. Call `select(vertex)` or `select(null)` for application-controlled selection. |
| `edgeLabel(edge)`, `directed(edge)` | Override the graph edge title or arrow visibility. |
| `edgeAction` | Give the connection button an accessible `label` and a `run(edge)` callback. The application owns the edit. |
| `onSelectionChange(vertices)` | Observe a set of selected vertices, including rectangle selection and clearing. Use `selectMany(vertices)` and `selectedVertices` for application-controlled multi-selection. |
| `contextMenu(target)` | Return action/group items for a vertex, edge or background, or a configured `ContextMenu` instance. An empty list leaves the browser menu available. Action labels are plain text. Supply trusted SVG icon markup for grouped buttons. Open with right-click, the Menu key or Shift+F10. Escape closes and restores focus. |
| `nodeClass(vertex)`, `edgeClass(edge)` | Supply CSS classes for a vertex or edge group. A node's graph type is also available on `[data-node-type]`. |
| `routeEdge(edge, from, to)` | Return an SVG path `d` and the connection label/action anchor `x, y`, using the actual card bounds. |
| `autoFit` | Defaults to true. Use false on an SVG with an application-controlled viewBox, e.g. for pan and zoom. |

## Ports and connection requests

Port IDs are unique per vertex and direction. An application can localize the accessible name of a port through its `label`. The library passes the optional `type` through to validation and exposes it as `data-type`.

```ts
import { Diagram, type Edge } from '@avensio/diagrams'

const endpoints = new Map<Edge, { from: string, to: string }>()
const diagram = new Diagram(host, {
  keyboardNavigation: true,
  ports: () => [
    { id: 'value', label: 'Value input', direction: 'input', type: 'number' },
    { id: 'result', label: 'Result output', direction: 'output', type: 'number' },
  ],
  validateConnection({ from, to }) {
    if (from.vertex === to.vertex) return 'Choose another card'
    return from.port.type === to.port.type || 'Choose a compatible input'
  },
  onInvalidConnection(_request, reason) { console.warn(reason) },
  onConnect({ from, to }) {
    const edge = diagram.graph.createEdge(from.vertex, to.vertex, '')
    endpoints.set(edge, { from: from.port.id, to: to.port.id })
  },
  edgePorts: edge => endpoints.get(edge),
})
```

With `onConnect`, select one port and then the opposite port by click or with Tab and Enter or Space. You can also drag from one port to the other. Escape cancels the gesture. The application receives a request oriented from output to input in either direction. A validation result of `false` or a diagnostic string rejects it. Only the application commits edits. Without `onConnect`, ports are display-only. The optional `routeEdge` callback takes priority over port routing. If endpoints are missing, the edge uses the normal card anchors.

Keyboard navigation is opt-in. The arrow keys move focus spatially among visible cards. Home and End focus the first and last card. Enter and Space select the focused card. The viewport pans to reveal cards outside the view.

Set `nodeStatus: vertex => ({ label: 'Processing', progress: 0.4 })` to reserve a footer with a text label and optional progress from 0 to 1. Return `undefined` to hide the footer. Call `diagram.updateVertex(vertex)` after a change. The CSS variables `--av-status`, `--av-progress`, `--av-port` and `--av-port-input` control colors. The footer text also appears in the accessible name. Size HTML cards to fit their container, which reserves 26 units for an active footer.

## Zoom and viewport

Every diagram, subdiagram and filtered view has its own `viewport`. Zoom belongs to the displayed SVG and is independent of the graph data. A factor of `2` means 200% magnification (two CSS pixels per SVG unit with the default aspect ratio).

```ts
diagram.viewport.setZoomFactor(2)                 // Center on the current viewport.
diagram.viewport.setZoomFactor(1.5, { x: 80, y: 40 }) // Keep this diagram point stationary.
console.log(diagram.viewport.zoomFactor)
diagram.fitToContent()
```

Set the zoom after the SVG has a rendered size. An explicit zoom persists across graph redraws. For wheel zoom around the cursor, middle/right drag to pan and background rectangle selection, call `diagram.enableViewport()` after the first render. Programmatic zoom also works without gestures. Use `diagram.viewport.onChange(() => updateLabel(diagram.viewport.zoomFactor))` to update a control when the viewBox or rendered size changes. The method returns an unsubscribe function. Disposing the diagram also releases its observers.

For custom editors, `bindNodeDrag` handles pointer capture and cancellation, and `editNodeTitle` edits a multiline label in SVG coordinates. Call `exportSVG(name)` or `exportPNG(name)` to download the current view.

## Style the diagram

```css
#approval-flow {
  --av-card: #fcfaf4;
  --av-border: #726447;
  --av-line: #5b614f;
  --av-selection: #155eb3;
  --av-focus: #77269b;
  --av-menu-background: #172f39;
  --av-menu-text: white;
}
#approval-flow .approval .av-card { stroke-dasharray: 4 2; }
```

Set `nodeClass: v => v.type === 'approval' ? 'approval' : ''` to apply the last rule. The default SVG also uses `--av-text` and `--av-label-background`. HTML cards use the application's CSS. Import their stylesheet alongside the renderer as in the workflow example. Put any styles needed for a standalone exported image inside the SVG's `style` element. The browser handles rasterization of SVGs with embedded HTML according to its canvas security rules.

Find the full method signatures and option types in the [typed API reference](./api/README).
