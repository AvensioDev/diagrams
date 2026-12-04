# Diagrams

Render a graph in an HTML container or an existing SVG element. Click a node or focus it with Tab and press Enter or Space to select it.

```sh
pnpm add @avensio/diagrams
```

Create the view on mount with `new Diagram(host, options)`. Its `graph` provides the vertex and edge factories. To display an existing graph, use `new Diagram(host, graph, options)`. All example imports come from `@avensio/diagrams`. Default styles are embedded.

## Views of the same graph

```ts
import { Diagram } from '@avensio/diagrams'

export function projectViews(overview: HTMLElement, detail: HTMLElement) {
  const diagram = new Diagram<{ team: string }>(overview)
  const service = diagram.createSubdiagram(detail, v => v.data?.team === 'Service')
  const ticket = diagram.graph.createVertex('Review request', undefined, { team: 'Service' })
  diagram.graph.addVertex(ticket)
  return { diagram, service }
}
```

A child uses its parent's graph instance. Its predicate narrows the parent view, including in nested subdiagrams. A connection appears when both endpoints are visible. Selection and layout belong to each view. Graph events schedule one redraw per view per microtask. Call `render()` to refresh immediately after a batch, after assigning a title directly or after changing layout settings. It also refreshes descendants. Call `dispose()` on unmount to release the SVG, child views, menus and graph subscriptions.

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

Use `enableViewport()` after the first render to enable middle/right drag to pan, cursor-anchored wheel zoom and background drag to select nodes. Pass `onChange` to observe the viewBox and call `fitToContent(padding)` to frame the visible nodes again. For custom editors, `bindNodeDrag` handles pointer capture and cancellation, and `editNodeTitle` edits a multiline label in SVG coordinates. Call `exportSVG(name)` or `exportPNG(name)` to download the current view.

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
