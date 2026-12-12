# @avensio/diagrams

Create an interactive SVG diagram with its own graph. Each call to `diagram.createSubdiagram(host)` creates an empty graph with its own vertex and edge sets. Use `diagram.createView(host, predicate)` to display a filtered view of an existing graph. Each display controls its own layout, selection, cards and menus.

```sh
pnpm add @avensio/diagrams
```

```ts
import { Diagram } from '@avensio/diagrams'

const diagram = new Diagram(document.getElementById('diagram')!, {
  onSelect: vertex => console.log(vertex.uuid),
})
const { graph } = diagram
const start = graph.createVertex('Start')
const review = graph.createVertex('Review')
graph.addVertex(start)
graph.addVertex(review)
graph.createEdge(start, review, '2 days later')
diagram.arrangeHierarchy(start, { direction: 'down', spacingY: 96 })
```

Create the view after the host mounts and call `diagram.dispose()` on teardown. Graph events refresh the SVG. After assigning data or changing external layout state, call `diagram.render()`. An existing graph can be passed as the second constructor argument.

Use `arrangeHierarchy(root, options)` to position a branch in the current view. It follows outgoing edges and uses the rendered card sizes. Choose `right`, `left`, `up` or `down`. After selecting a node, `diagram.arrangeDescendants('down')` arranges its branch. To center sibling rows across all branches, call `diagram.orderHierarchically2()`. Applications can also keep their own coordinates or supply a `layout` callback.

For graphs with shared successors use `diagram.arrangeDag()`. Add `ports`, `edgePorts`, `validateConnection` and `onConnect` to accept mouse, touch and keyboard connection requests. Set `keyboardNavigation: true` to move between cards with the arrow keys. Display a status and optional progress fraction with `nodeStatus`. [Ports and keyboard example](./docs/api.md#ports-and-connection-requests) · [DAG layouts](./docs/layouts.md#directed-acyclic-graphs)

Read the current magnification with `diagram.viewport.zoomFactor` or set it with `diagram.viewport.setZoomFactor(2)` for 200%. Each subdiagram and filtered view zooms independently.

Default styles are embedded. Set CSS variables on the host, use `nodeClass` and `edgeClass` for individual elements, or pass an HTML card renderer. A `VertexEmitter` can choose a renderer by node type. Configure `contextMenu` for actions on nodes, edges or the background. The callbacks receive the original graph objects.

Run `pnpm install` and `pnpm dev` in the package checkout. In the English playground, right-click **Review** or select it and press **Layout menu** to turn its branch. Switch the whole tree to a radial layout and back. The workflow example lets you insert a step using a connection’s context menu or plus button. Both examples ship in the tarball. [Examples and source](./examples/) · [API, styling and subdiagrams](https://docs.avensio.de/packages/diagrams/docs/)
