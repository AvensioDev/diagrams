# Diagrams

Render a graph in an HTML container or an existing SVG element. Click a node or focus it with Tab and press Enter or Space to select it.

```sh
pnpm add @avensio/diagrams
```

Create the view on mount with `new Diagram(host, options)`. Its `graph` provides the vertex and edge factories. To display an existing graph, use `new Diagram(host, graph, options)`. All example imports come from `@avensio/diagrams`. Default styles are embedded.

## Subdiagrams and filtered views

A project overview can contain one “Approval” node while its detail panel shows the steps of that approval. Create a subdiagram for the steps. Each call creates an empty graph, including when called on another subdiagram. Add the steps and their connections to the child graph.

```ts
import { Diagram } from '@avensio/diagrams'

export function approvalDiagram(overview: HTMLElement, detail: HTMLElement) {
  const project = new Diagram(overview)
  project.graph.addVertex(project.graph.createVertex('Approval'))

  const approval = project.createSubdiagram(detail)
  const { graph } = approval
  const review = graph.createVertex('Review request')
  const sign = graph.createVertex('Sign off')
  graph.addVertex(review)
  graph.addVertex(sign)
  graph.createEdge(review, sign, 'After review')
  return { project, approval }
}
```

Removing the review step from `approval.graph` leaves the overview intact. Each graph emits its own events. A subdiagram uses standard graph vertices and edges and can declare its own vertex data type with `createSubdiagram<StepData>(host)`.

For a second view of existing data, use `approval.createView(host, vertex => vertex.title === 'Review request')`. That view shares the underlying graph, so edits are visible in every view of it. Filters compose in nested views. A connection appears when both endpoints pass the filter.

Selection and layout belong to each display. Graph events schedule one redraw per view per microtask. Call `render()` after directly assigning a title or changing layout settings to refresh the diagram and its filtered views immediately. Call `dispose()` on the parent to release its SVG, nested diagrams, views, menus and subscriptions. Graph data stays available to the application.

## Hierarchical layouts

Call `arrangeHierarchy` on any diagram or filtered view to arrange the visible descendants of a vertex. The root anchors the branch at its current position. The default balanced layout grows to the right and reserves space for the actual card sizes in each subtree.

```ts
const positions = diagram.arrangeHierarchy(request, { direction: 'down', spacingX: 48, spacingY: 96 })
```

The returned map contains a diagram point for each moved vertex. The view keeps these positions across redraws. Call the method again after changing the branch or resizing its cards. Call `diagram.resetLayout()` to resume positioning from the graph and the view's `layout` callback. Each call acts on one view. Other views keep their positions.

The layout follows edges from `from` to `to` and visits visible vertices breadth-first in graph edge order. When paths converge, the first parent at the shortest distance determines placement. A cycle terminates at the first revisit. Every connection continues to render, including connections outside the computed tree.

| Strategy | Placement |
| --- | --- |
| `balanced` (default) | Distribute subtrees in separate lanes. Choose `left`, `right`, `up` or `down` and adjust `spacingX` and `spacingY` in SVG units. |
| `rows` | Place siblings right to left starting from the supplied `viewportWidth`. |
| `columns` | Align successive generations to the right using sibling widths. Set `rootSiblingWidth` when arranging part of an existing column. |
| `centered` | Center each sibling row below its parent. Supply `measureWidth(vertex)` to base spacing on content width. |
| `radial` | Place each generation on a ring around the root, with an angular sector for each subtree. To position siblings around their individual parent, supply `ring(vertex, index, siblingCount)` to choose their radius and angle in radians. |
| `cyclic` | Reproduce the original editor's parent-relative rings and adaptive radius. |

The following commands are available on every `Diagram`, including subdiagrams and filtered views.

| Command | Scope and layout |
| --- | --- |
| `orderHierarchically(root?)` | Right-to-left rows using the width of the current viewBox. Omit the root to arrange all branches. |
| `orderHierarchically2(root?)` | Center sibling rows for one root or all branches. |
| `orderHierarchicallyRightLayout(root)` | Arrange this root's descendants in columns, taking its siblings' widths into account. Without a root the command leaves the view as it is. |
| `arrangeDescendants(direction)` | Arrange the single selected vertex's branch. Accepts the four directions or `center` for the row layout. |
| `orderCyclic()` | Apply the cyclic layout to every branch. |

Commands that arrange all branches start with visible vertices that have no incoming visible edge. In a cycle without such a root, the first remaining vertex anchors the branch. A vertex reached from several roots takes its position from the first one.

Editors that subclass `Diagram` can override `hierarchySource()` to supply domain roots, children, siblings, selection and card measurements. Override `applyLayoutPositions()` to persist the result. Mindmap inherits all five commands and supplies its topic hierarchy through these hooks.

For a domain-specific hierarchy or persisted coordinates, import `layoutHierarchy` from `@avensio/diagrams`. Pass the root, a function returning its ordered children, a function returning each node's bounds and the same layout options. The function works on your original nodes and returns their positions without touching the DOM.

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

### Zoom and viewport

Every diagram, subdiagram and filtered view has its own `viewport`. Zoom belongs to the displayed SVG and is independent of the graph data. A factor of `2` means 200% magnification (two CSS pixels per SVG unit with the default aspect ratio).

```ts
diagram.viewport.setZoomFactor(2)                 // Center on the current viewport.
diagram.viewport.setZoomFactor(1.5, { x: 80, y: 40 }) // Keep this diagram point stationary.
console.log(diagram.viewport.zoomFactor)
diagram.fitToContent()
```

Set the zoom after the SVG has a rendered size. An explicit zoom persists across graph redraws. For wheel zoom around the cursor, middle/right drag to pan and background rectangle selection, call `diagram.enableViewport()` after the first render. Programmatic zoom also works without gestures. Use `diagram.viewport.onChange(() => updateLabel(diagram.viewport.zoomFactor))` to update a control when the viewBox or rendered size changes. The method returns an unsubscribe function. Disposing the diagram also releases its observers.

For custom editors, `bindNodeDrag` handles pointer capture and cancellation, and `editNodeTitle` edits a multiline label in SVG coordinates. Call `exportSVG(name)` or `exportPNG(name)` to download the current view.

### Style the diagram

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

[Run the two examples](./examples) · [Typed API](./api/README) · [Build and release](./development)
