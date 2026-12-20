# Hierarchical layouts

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

## Directed acyclic graphs

`diagram.arrangeDag({ direction: 'right', spacingX: 88, spacingY: 44 })` arranges every visible vertex, including isolated cards. Each card appears one layer beyond its last predecessor. A layer accounts for the widest or tallest rendered card. The cross-axis order follows the average center of a card’s predecessors, with insertion order breaking ties.

For a filtered view, only edges whose endpoints are both visible affect the result. Repeated links between the same pair count once. The layout reads edges from `from` to `to` and throws a `RangeError` on cycles before changing any positions. It leaves the graph’s coordinates and incident edges intact. Call `resetLayout()` to restore the previous coordinate source.

In this layout, inputs face the preceding layer and outputs face the next. A connection that skips at least one layer follows an outside lane and keeps its label there. A custom `routeEdge` overrides this path. Call `arrangeDag` again to recompute the layers after changing the topology or card sizes. Ordinary edits and highlights keep the current positions. Try the [two-input comparison](./examples#connect-named-ports).

The DOM-independent `layoutDag(nodes, childrenOf, boundsOf, options)` takes an iterable of nodes, a callback returning each node’s successors and a callback returning its measured bounds. It returns a map from node to point. Choose `left`, `right`, `up` or `down`. Keep the returned coordinates in separate view state if the application needs to persist them.
