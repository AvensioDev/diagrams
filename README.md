# @avensio/diagrams

Interactive SVG views for graphs from `@avensio/graph`. Vertices and edges keep their graph identity. The view handles drawing, focus and selection.

```sh
pnpm add @avensio/diagrams @avensio/graph
```

```ts
import { Graph } from '@avensio/graph'
import { Diagram } from '@avensio/diagrams'

const graph = new Graph()
const start = graph.createVertex('Start')
const review = graph.createVertex('Review')
graph.addVertex(start)
graph.addVertex(review)
graph.createEdge(start, review, '2 days later')
new Diagram(document.getElementById('diagram')!, graph, {
  onSelect: vertex => console.log(vertex.uuid),
})
```

Create the view after the host element mounts. Default styles travel inside the SVG, including in serialized SVG output. Set CSS variables on the host to theme the view. Supply `layout` for positions and sizes, `renderNode` for HTML cards and `edgeAction` for a button on each connection. Call `render()` after editing the graph.

Both runnable TypeScript examples are included in [examples](./examples/) and explained in the [package documentation](https://docs.avensio.de/packages/diagrams/docs/examples). From the package checkout, run `pnpm build` and `pnpm exec vite examples`.
