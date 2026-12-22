---
description: Edit graph diagrams with typed cards, named ports, layered layouts and a rotatable SVG view.
---

# Diagrams

`@avensio/diagrams` draws and edits graphs in SVG. Try an [editable mind map](./examples#editable-mind-map), inspect the same topics in 3D or connect named ports in a [data flow](./examples#connect-named-ports). Each view keeps its own layout, selection and camera.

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

- [Save and reopen editable SVGs or exchange graph files](./io) or try the [interactive converter](./examples#import-and-export).
- Define node types, connection rules and keyboard commands in [Editing & Schemas](./editing).
- Add [overlay controls or a 3D view](./spatial) and explore [grouped components](./examples#system-architecture).
- [Search nodes and connections](./spatial#search-hierarchy-and-full-screen) or [link diagrams and restore visits](./spatial#linked-diagrams) with `GraphNavigator`.
- Look up card rendering, connection actions, selection, styling and zoom in the [API reference](./api).
- Display a second view of a graph or create an independent diagram in [Subdiagrams & Views](./views).
- Arrange a workflow with feedback loops, a strict DAG or a single branch with [Graph Layouts](./layouts).
- Try the [review loop](./examples#review-loop) and open the context menu for a multiple selection.
- [Connect named ports](./examples#connect-named-ports), trace a card’s inputs or insert a step between two workflow cards.
