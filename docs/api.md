# API reference

## Create a diagram

Pass an HTML container or an SVG element to `new Diagram(host, options)`. Use `addNode` and `connect` to create graph objects through the [schema and validation API](./editing). You can also work directly with `diagram.graph`. To display a graph your application already owns, pass it as the second argument to `new Diagram(host, graph, options)`.

## Import and export

Import `DiagramIO` and `downloadDiagram` from `@avensio/diagrams/io`. See the [file exchange guide](./io) for view exports and the [Graph IO guide](https://docs.avensio.de/packages/graph/docs/io) for formats and adapter contracts. See the [typed interchange API](./api/@avensio/namespaces/io/README) for the full contracts.

| Call | Result |
| --- | --- |
| `diagram.toSVG()` | Get a standalone, editable SVG string from the current view, including queued graph edits. |
| `diagram.exportSVG(fileName?)` | Download the same SVG, defaulting to `diagram.svg`. |
| `new DiagramIO(registryOrFormats?)` | Defaults to `diagramFormats` (SVG and the six graph formats). Supply a format list or a shared `GraphIO` for a custom registry. |
| `io.graphIO` | The underlying registry for graph-only operations. |
| `diagramImport(result)` | Adapt a `GraphImport` to the editor without copying the graph. |
| `io.register(format)` | Add a reader, writer or both. Duplicate IDs throw. |
| `io.detect(text, hints?)` | A matching reader or `undefined`. |
| `await io.read(textOrSvgElement, options?)` / `await io.readFile(file, options?)` | A new graph, card sizes, presentation settings, the matched format and warnings. Mount with `new Diagram(host, result.graph, result)`. |
| `await io.write(viewOrGraph, formatId)` | Exported text, the chosen format and warnings. Pass the rendered view for `svg`. |
| `downloadDiagram(file, fileName?)` | Trigger a browser download of an export. |
| `diagram.edgePortsOf(edge)` | The effective output/input IDs from `edgePorts`, `edge.data.diagramPorts` or `edge.ports`. |

## Cards, connections and interaction

| Option | Use |
| --- | --- |
| `schema` | Define node renderers, sizes and ports, edge styles and an optional DAG constraint. |
| `autoConnect` | Set to `true` or supply default edge properties for accepted port gestures. |
| `edgeEndings(edge)` | Choose `start` and `end` independently from `none`, `circle`, `diamond`, `arrow` (open) and `triangle` (filled). |
| `nodeGroup(vertex)` | Return `{ id, label, className? }` to wrap cards sharing an ID in a named region. The frame follows the cards during movement. |
| `layout(vertex, index)` | Return any of `x`, `y`, `width` and `height` in SVG units. Coordinates describe the top-left corner. The fallback uses the vertex point or stacks the nodes vertically. |
| `nodeTitle(vertex)` | Supply a plain-text display and accessible name. Default titles wrap and preserve line breaks. |
| `renderNode(vertex)` | Return an HTML element, or supply a `VertexEmitter<Data, HTMLElement>` with registered match/render pairs. The first matching renderer wins, in ascending priority order. An undefined result uses the SVG title. Size the card with `layout` and import its CSS in the application. |
| `onSelect(vertex)` | Receive the selected graph vertex. Call `select(vertex)` or `select(null)` for application-controlled selection. |
| `edgeLabel(edge)`, `directed(edge)` | Override the graph edge title or arrow visibility. |
| `edgeAction` | Give the connection button an accessible `label` and a `run(edge)` callback. The application owns the edit. |
| `onSelectionChange(vertices)` | Observe a set of selected vertices, including rectangle selection and clearing. Use `selectMany(vertices)` and `selectedVertices` for application-controlled multi-selection. |
| `contextMenu(target)` | Return actions for a vertex, edge or the background when at most one card is selected. |
| `selectionContextMenu(vertices, target)` | Return actions that apply to the current multiple selection. The first argument is a `ReadonlySet<V>` snapshot. |
| `nodeClass(vertex)`, `edgeClass(edge)` | Supply CSS classes for a vertex or edge group. A node's graph type is also available on `[data-node-type]`. |
| `routeEdge(edge, from, to)` | Return an SVG path `d` and the connection label/action anchor `x, y`, using the actual card bounds. |
| `initialViewBox`, `initialRouting` | Restore a 2D camera and layered routes by vertex ID. Editable SVG imports supply these when available. |
| `autoFit` | Defaults to true. Use false on an SVG with an application-controlled viewBox, e.g. for pan and zoom. |

## Editor and view controls

| Method | Effect |
| --- | --- |
| `enableDragging(options)` | Move one card or a selection. Returns a disposer. |
| `enableEditing(options)` | Bind configurable child, rename and deletion commands and return a `DiagramEditor`. Includes dragging by default. |
| `positionOf(vertex)`, `setPositions(positions)` | Read or set view-local coordinates without changing the graph. |
| `branch(vertices)` | Collect the visible roots and all reachable descendants. |
| `mountControls(options)` | Mount four configurable corner slots. Each accepts HTML, a [legend](./spatial#declarative-legends), a callback or `false`. Returns a disposer. |
| `mountControls({ navigation })` | Connect a [shared navigation history](./spatial#linked-diagrams) to application-defined search results and destinations. |
| `refreshNavigation()` | Refresh the links shown on cards after the application's link index changes. |
| `reveal(nodeId, otherEndpoint?, edgeId?)` | Center and highlight a node or connection in the current view. |
| `enableOrbit(options)` | Project 3D points in the existing SVG. Returns a controller with `rotate`, `center`, `reset` and `dispose`. |

See [Editing & Schemas](./editing) for a typed task editor and [Controls & 3D](./spatial) for a camera toggle.

## Selection and context menus

Click a card or press Enter or Space to select it. Hold Shift during any of these actions to add or remove a card. You can also drag a selection rectangle with the viewport enabled or call `diagram.selectMany(vertices)`. Observe the full selection with `onSelectionChange`.

Open the menu with a right-click, the Menu key or Shift+F10. Escape closes it and restores focus. With multiple selected cards, opening a menu keeps that selection intact, including on an edge or the background. Only `selectionContextMenu` runs. Filter its items against the selected graph objects, as in the [review loop](./examples#review-loop). A regular click returns to a single selection.

Both callbacks receive a `MenuTarget<V, E>` with kind `vertex`, `edge` or `background`. A `MenuResult` can be a list of actions and groups, a configured `ContextMenu` or `undefined`. Action labels are plain text. Supply trusted SVG markup for group icons. An omitted callback, an empty menu or an empty list shows nothing. The diagram suppresses the browser menu within its SVG. Right-dragging pans with the viewport enabled and opens no menu.

## Arrange a directed graph

Call `diagram.arrangeLayered(options)` to position the visible graph, including cycles. Call `diagram.arrangeDag(options)` for the strict variant. Both return a map from the original vertices to their positions. Pass a `LayeredLayoutOptions` or `DagLayoutOptions` object with optional `direction`, `spacingX` and `spacingY`. The [layout guide](./layouts#layered-layouts) covers routing, cycle handling and the DOM-independent functions.

## Ports and connection requests

Return an array of `DiagramPort` objects for each card. IDs must be nonempty and unique per vertex and direction. You can rename a `label`, reorder the array, or reuse an ID on another card without changing the saved connections. The optional `type` is available to the application validator and as `data-type`.

```ts
import { Diagram, type DiagramPort, type Edge, type EdgePorts } from '@avensio/diagrams'

const host = document.querySelector<HTMLElement>('#diagram')!
const endpoints = new Map<Edge, EdgePorts>()
const diagram = new Diagram(host, {
  keyboardNavigation: true,
  ports: (): DiagramPort[] => [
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

const start = diagram.graph.createVertex('Start')
const end = diagram.graph.createVertex('End')
diagram.graph.addVertex(start)
diagram.graph.addVertex(end)
diagram.render()
diagram.getPort(start.uuid, 'output', 'result')?.focus()
```

With `onConnect`, click two pins or drag between them. For the keyboard, focus a port with Tab and press Enter or Space, then repeat at the other end. The viewport pans to reveal off-screen ports at the current zoom. Escape cancels and returns focus to the first port. Start at either end. Every `PortConnection<V>` has a `from` output and a `to` input. Each `PortEndpoint<V>` carries the original vertex and port.

Keep `validateConnection` free of side effects. It runs once for each visible opposite port when a gesture starts, again when the view updates and once more for the submitted pair. A check marks a valid destination. A cross marks a rejected one. Hover, drag over or focus a target to see the diagnostic. The hint stays legible as you zoom. A string supplies the reason, while `false` shows a generic message. Only a submitted rejection calls `onInvalidConnection`. Only an accepted request calls `onConnect`. The application decides which edges to create, replace or store.

`getPort(vertexId, direction, portId)` returns the rendered SVG group or `undefined` for hidden or missing ports. A candidate exposes `data-connection-target="valid"` or `"invalid"` and an accessible description. Style feedback with `--av-port-valid`, `--av-port-invalid`, `--av-port-hint` and `--av-port-hint-text`. Omit `onConnect` and `autoConnect` for display-only ports. A custom `routeEdge` takes priority over automatic routing. Return `undefined` for individual edges that should follow the default route. Missing endpoint IDs on existing graph edges fall back to card anchors.

## Highlight related cards and edges

`setHighlight` replaces the trace in one view. The optional `vertices` and `edges` fields of `DiagramHighlight` accept iterables of graph objects or UUIDs. The view tracks their IDs across redraws. The application chooses which items belong together. See the [interactive upstream trace](./examples#connect-named-ports).

```ts
const edge = diagram.graph.createEdge(start, end, '')
endpoints.set(edge, { from: 'result', to: 'value' })
diagram.setHighlight({ vertices: [edge.from, edge.to], edges: [edge] })
// Later, when the user dismisses the trace
diagram.clearHighlight()
```

These calls change the SVG highlight in place. They preserve selection, focus, manual positions, the active layout and the viewport. Style the outline and connection with `--av-highlight` or target `[data-highlighted]` on a node or edge group.

## Keyboard navigation and status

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

`viewport.save()` returns a function that restores the current camera and wheel count. For custom editors, `bindNodeDrag` handles pointer capture and cancellation, and `editNodeTitle` edits a multiline label in SVG coordinates. Call `exportSVG(name)` or `exportPNG(name)` to download the current view.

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

Set `nodeClass: v => v.type === 'approval' ? 'approval' : ''` to apply the last rule. The default SVG also uses `--av-text` and `--av-label-background`. HTML cards use the application's CSS. Import their stylesheet alongside the renderer as in the workflow example. SVG downloads capture the built-in theme variables and common HTML card styles. Embed other required styles in the SVG's `style` element. The browser handles rasterization of SVGs with embedded HTML according to its canvas security rules.

Use `--av-group`, `--av-group-border` and `--av-group-text` for the frame around a visual group. Grouping and selection are independent. See the [interactive system diagram](./examples#system-architecture).

Find the full method signatures and option types in the [typed API reference](./api/README).
