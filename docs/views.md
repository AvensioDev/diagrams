# Subdiagrams and filtered views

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

For a second view of existing data, use `approval.createView(host, vertex => vertex.title === 'Review request')`. That view shares the underlying graph, so edits are visible in every view of it. Filters compose in nested views. A connection appears when both endpoints pass the filter. A view inherits the parent schema by default and can supply its own. Enable gestures and controllers independently on each view. [Editing & Schemas](./editing) · [Controls & 3D](./spatial)

Selection and layout belong to each display. Graph events schedule one redraw per view per microtask. Call `render()` after directly assigning a title or changing layout settings to refresh the diagram and its filtered views immediately. Call `dispose()` on the parent to release its SVG, nested diagrams, views, menus and subscriptions. Graph data stays available to the application.
