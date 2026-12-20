---
description: Draw interactive graphs with labeled connections, custom cards, layered layouts and feedback loops.
---

# Diagrams

`@avensio/diagrams` displays graph vertices and edges in an interactive SVG. Use it to draw a branching hierarchy or a workflow where people can select a step or insert one along a connection.

## Installation

```sh
pnpm add @avensio/diagrams
```

The package includes the graph implementation and default SVG styles.

## Quick start

Give the diagram a container and create the view after the container mounts.

```html
<div id="approval-flow"></div>
```

```ts
import { Diagram } from '@avensio/diagrams'

const host = document.querySelector<HTMLElement>('#approval-flow')!
const diagram = new Diagram(host, {
  onSelect: vertex => console.log(vertex.title),
})

const { graph } = diagram
const request = graph.createVertex('Request')
const review = graph.createVertex('Review')
graph.addVertex(request)
graph.addVertex(review)
graph.createEdge(request, review, '2 days later')
diagram.arrangeHierarchy(request, { direction: 'down' })
```

Click a node to select it, or focus it with Tab and press Enter or Space. Call `diagram.dispose()` when removing the view.

## Explore further

- Look up card rendering, connection actions, selection, styling and zoom in the [API reference](./api).
- Display a second view of a graph or create an independent diagram in [Subdiagrams & Views](./views).
- Arrange a workflow with feedback loops, a strict DAG or a single branch with [Graph Layouts](./layouts).
- Try the [review loop](./examples#review-loop) and open the context menu for a multiple selection.
- [Connect named ports](./examples#connect-named-ports), trace a card’s inputs or insert a step between two workflow cards.
