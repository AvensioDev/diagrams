# Graph layouts

| What you want to arrange | Diagram method | Pure function |
| --- | --- | --- |
| Directed graph with branches, joins or feedback loops | `arrangeLayered()` | `layoutLayered()` |
| Directed graph that must be acyclic | `arrangeDag()` | `layoutDag()` |
| Tree or an individual branch | `arrangeHierarchy(root)` | `layoutHierarchy()` |

## Layered layouts

Call `diagram.arrangeLayered({ direction: 'right', spacingX: 88, spacingY: 44 })` to arrange all visible vertices, including isolated cards. Direction can be `right` (the default), `left`, `up` or `down`. Inputs face the preceding layer and outputs face the next. The result is a map from the original vertices to their positions in this view.

The layout follows edges from `from` to `to`. A depth-first traversal visits natural roots first, then any remaining components in vertex order. It sets aside connections to active ancestors and self-loops when assigning layers. Each card follows its last remaining predecessor. The graph keeps all edges and their original directions. Applications can decide which new connections to accept through [port validation](./api#ports-and-connection-requests).

Repeated links between a pair count once for placement. A layer accounts for the widest or tallest rendered card. Cards are ordered across the layer by the average center of their predecessors. Only connections with both endpoints in the view affect placement. Keep vertex and outgoing edge order stable for repeatable results.

Return paths, self-loops and connections that skip a layer travel around the cards, with their labels and actions on the outside tracks. Leave at least 32 units between layers for the default pins and arrowheads, and more for long labels or action buttons. A custom `routeEdge` takes priority. Try the [review loop](./examples#review-loop) or the [two-input comparison](./examples#connect-named-ports).

Call the layout method again after changing the topology or resizing cards. Ordinary redraws and highlights keep the current positions. Call `diagram.resetLayout()` to restore the graph coordinates and `layout` callback. Use `diagram.fitToContent()` to include the outside tracks after a manual zoom.

For applications that manage their own coordinates, `layoutLayered` takes an iterable of nodes, a successor callback and a bounds callback. It returns positions without touching the DOM or mutating the input.

```ts
import { layoutLayered, type LayeredLayoutOptions } from '@avensio/diagrams'

const links = new Map<string, string[]>([
  ['Draft', ['Review']],
  ['Review', ['Publish', 'Draft']],
  ['Publish', []],
])
const options: LayeredLayoutOptions = { direction: 'down', spacingY: 72 }
const layerPositions = layoutLayered(
  links.keys(),
  node => links.get(node) ?? [],
  () => ({ x: 0, y: 0, width: 156, height: 84 }),
  options,
)
```

## Directed acyclic graphs

`diagram.arrangeDag(options)` and `layoutDag(nodes, childrenOf, boundsOf, options)` share the layered placement algorithm. For acyclic input, both modes give identical positions. The strict methods throw a `RangeError` on a visible cycle, including a self-loop, before replacing the current layout.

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
| `cyclic` | Place children on rings around each parent with an adaptive radius. |

The following commands are available on every `Diagram`, including subdiagrams and filtered views.

| Command | Scope and layout |
| --- | --- |
| `orderHierarchically(root?)` | Right-to-left rows using the width of the current viewBox. Omit the root to arrange all branches. |
| `orderHierarchically2(root?)` | Center sibling rows for one root or all branches. |
| `orderHierarchicallyRightLayout(root)` | Arrange this root's descendants in columns, taking its siblings' widths into account. Without a root the command leaves the view as it is. |
| `arrangeDescendants(direction)` | Arrange the single selected vertex's branch. Accepts the four directions or `center` for the row layout. |
| `orderCyclic()` | Apply the cyclic layout to every branch. |

Commands that arrange all branches start with visible vertices that have no incoming visible edge. In a cycle without such a root, the first remaining vertex anchors the branch. A vertex reached from several roots takes its position from the first one.

Editors that subclass `Diagram` can override `hierarchySource()` to supply domain roots, children, siblings, selection and card measurements. Override `applyLayoutPositions()` to persist the result.

For a domain-specific hierarchy or persisted coordinates, import `layoutHierarchy` from `@avensio/diagrams`. Pass the root, a function returning its ordered children, a function returning each node's bounds and the same layout options. The function works on your original nodes and returns their positions without touching the DOM.
