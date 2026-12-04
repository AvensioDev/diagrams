# Diagrams

Render a graph in an HTML container or an existing SVG element. Click a node or focus it with Tab and press Enter or Space to select it.

```sh
pnpm add @avensio/diagrams
```

Import `Diagram`, `Graph`, `Vertex` and `Edge` from `@avensio/diagrams`. The package re-exports the graph classes and installs `@avensio/graph` automatically. Applications with an existing graph can pass it directly to the view.

The library embeds its default stylesheet. In Vue, construct the view in `onMounted` with a template ref. Removing its host also removes the view and its element listeners.

| Option | Use |
| --- | --- |
| `layout(vertex, index)` | Return any of `x`, `y`, `width` and `height` in SVG units. Coordinates describe the top-left corner. The fallback uses the vertex point or stacks the nodes vertically. |
| `nodeTitle(vertex)` | Supply a plain-text display and accessible name. Default titles wrap and preserve line breaks. |
| `renderNode(vertex)` | Return an HTML element to draw inside the card. Size the card with `layout` and import its CSS in the application. |
| `onSelect(vertex)` | Receive the selected graph vertex. Call `select(vertex)` or `select(null)` for application-controlled selection. |
| `edgeLabel(edge)`, `directed(edge)` | Override the graph edge title or arrow visibility. |
| `edgeAction` | Give the connection button an accessible `label` and a `run(edge)` callback. The application owns the edit. |
| `autoFit` | Defaults to true. Use false on an SVG with an application-controlled viewBox, e.g. for pan and zoom. |

Call `render()` after graph or layout changes. Node groups are keyed by UUID. Use `updateVertex(vertex)` when moving one explicitly positioned vertex. Its adjacent connections move with it.

The stylesheet reads `--av-card`, `--av-border`, `--av-text`, `--av-line`, `--av-label-background`, `--av-selection` and `--av-focus` from the host. A solid selection outline and a dashed keyboard focus outline remain visible around custom HTML cards.

[Run the two examples](./examples) · [Typed API](./api/README) · [Build and release](./development)
