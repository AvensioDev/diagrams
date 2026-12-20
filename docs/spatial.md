# Controls and 3D views

## Overlay slots

Mount controls after arranging the graph. The overlay lives in an HTML host outside the SVG, so its buttons keep their size during zoom and stay out of exports. Give the diagram a container with a stable size. The following example starts in 2D and switches cameras through a custom corner slot.

```html
<div id="sky"></div>
<style>
  #sky { position: relative; padding-block: 56px 132px; --av-control-bg: #223141; --av-control-text: #f0f8ff; }
  #sky .av-diagram { width: 100%; height: 360px; }
  #sky button:not([data-control]) { border: 0; border-radius: 6px; padding: 8px 14px; cursor: pointer; color: white; background: #18594f; }
</style>
```

```ts
import { Diagram, type DiagramPoint, type OrbitController, type Vertex } from '@avensio/diagrams'

const sky = new Diagram<DiagramPoint>(document.querySelector<HTMLElement>('#sky')!, {
  layout: () => ({ width: 120, height: 48 }),
  directed: () => false,
})
const sun = sky.addNode({ title: 'Sun', data: { x: 0, y: 0, z: 50 } })
const east = sky.addNode({ title: 'East', data: { x: 220, y: -70, z: 120 } })
const west = sky.addNode({ title: 'West', data: { x: -220, y: 70, z: -120 } })
sky.connect(sun, east)
sky.connect(sun, west)
sky.arrangeHierarchy(sun, { direction: 'down' })
sky.enableViewport()

let orbit: OrbitController<Vertex<DiagramPoint>> | undefined
const toggle = document.createElement('button')
toggle.type = 'button'
toggle.textContent = 'Show 3D'
toggle.onclick = () => {
  if (orbit) {
    orbit.dispose()
    orbit = undefined
    toggle.textContent = 'Show 3D'
  } else {
    orbit = sky.enableOrbit({
      position: vertex => vertex.data!,
      weight: vertex => vertex === sun ? 1.2 : 1,
      radius: 260,
      distance: 1000,
    })
    toggle.textContent = 'Show 2D'
  }
}
sky.mountControls({
  slots: { topLeft: toggle },
  actions: { reset: () => orbit ? orbit.reset() : sky.fitToContent() },
  labels: { reset: 'Recenter' },
})
```

| Corner | Default |
| --- | --- |
| `topLeft` and `bottomLeft` | Empty, available for controls or a selection summary |
| `topRight` | Fit content, copy SVG markup and toggle full screen |
| `bottomRight` | Hierarchy, pan, reset, search and zoom |

Pass an HTML element to replace a slot, `false` to hide it, or `defaults => ...` to return a wrapper containing the supplied buttons. The overlay mounts into the SVG's HTML parent by default. Supply `host` for a separate container. Use `actions` to override or disable individual buttons and `labels` to provide accessible names. The keys are `fit`, `copy`, `up`, `left`, `reset`, `right`, `down`, `zoomIn`, `zoomOut`, `fullscreen`, `hierarchy` and `search`.

Fit measures the current content with the chosen `padding` in diagram units. Reset restores the camera captured at mount. Copy writes SVG text to the clipboard when the browser permits it. Set `--av-control-inset`, `--av-control-size`, `--av-control-bg`, `--av-control-text`, `--av-control-border` and `--av-control-hover` on the host. Reserve space near occupied corners with host padding or the SVG height. The function returned from `mountControls` removes the overlay. Remounting or disposing the diagram also removes it.

## Search, hierarchy and full screen

Search occupies the bottom left cell of the navigation pad. Hierarchy occupies the top left cell. Set `tools: 'topRight'` when the lower right corner holds a legend. This places search at the left edge of the top row. Panels open to the left when space permits and move above or below the controls in narrow containers.

Type terms in any order to search visible node names, IDs, card text and connections including endpoint names. Use the arrow keys to preview matches, Enter or the result button to focus a match and Escape to close. Activating a node selects it. An edge highlights the connection and both endpoints independently of the current selection. Use `searchLabel(kind, id)` to provide readable labels. For batched connections omitted from the SVG edge layer, supply `extraEdges` as a function returning an iterable of objects with `id`, `source`, `target` and optional `label`. Those connections participate in search and arrangement and can be found by their endpoints.

The hierarchy menu previews a layered layout in four directions, including cyclic graphs. In 3D each layer also gets a depth offset. Original layout restores the application's coordinates and routes. Dragging individual cards is suspended in this preview. `onLayout(direction)` replaces the automatic fit after each change. The original layout passes `undefined`.

Full screen targets the HTML host, including all controls. The button follows the browser's fullscreen state, including exit with Escape. Embedding pages must permit the Fullscreen API. If the browser declines, the diagram stays in place and the control announces `fullscreenError`.

## Declarative legends

Pass a `DiagramLegend` to any corner of `mountControls`. It replaces that corner’s buttons and keeps its screen size while the graph moves. Other corners still accept buttons or custom HTML.

```ts
sky.mountControls({
  slots: {
    topLeft: toggle,
    bottomLeft: {
      label: 'Map key',
      legend: [
        { label: 'Road', line: 'solid' },
        { label: 'Trail', line: 'dashed', color: 'var(--trail-color)' },
        { label: 'Boundary', line: 'dotted', color: '#818cf8' },
        { label: 'Station', symbol: 'diamond', color: '#0d9488' },
      ],
    },
  },
})
```

Each `LegendItem` has a plain-text label, an optional CSS color and either a line pattern or a symbol (`circle`, `square`, `diamond`). The optional outer label names the list for assistive technology. An empty array hides the corner. Set `--av-legend-text`, `--av-legend-font-size`, `--av-legend-gap`, `--av-legend-spacing`, `--av-legend-length`, `--av-legend-stroke` and `--av-legend-size` on the host to style the text, gaps, lines and symbols. The legend stays outside SVG exports.

## Rotate a graph

`enableOrbit` projects three-dimensional points onto the SVG. It takes positions from `position(vertex, index, count)`, then `vertex.point`, then `spherePoint(index, count, radius)`. The camera reads coordinates in world units. The projected coordinates are card centers and the original 2D layout stays in the view.

- Drag with the left button or a finger to rotate. Release to coast. Set `inertia: false` to disable coasting. Reduced-motion preferences also disable it.
- Use the wheel to zoom and right-drag to pan with `enableViewport()`. Double-click to center a card. Hover to emphasize its incident links and neighbours. Set `hover: false` to leave highlighting to the application.
- Call `rotate(yaw, pitch)` with angular increments in radians, `center(vertex)` to change the pivot or `reset()` to return to the initial orientation. Right-click uses the diagram's regular menu callbacks.
- Call `orbit.dispose()` to restore the 2D positions, stacking order and zoom. Selection and graph edits stay with the diagram. Use a second `createView` when both cameras should be visible at once.

`radius` controls the default sphere and depth fade. `distance` controls perspective and defaults to four times the radius. `target` sets a world-space pivot. `weight(vertex)` scales the card and text, and `edgeWeight(edge)` scales line width. Farther cards render first. The camera clips points behind its near plane. A custom `routeEdge` can override the default straight connection between projected outlines.

The spatial view is for exploration. While it is active, left drag rotates, the port layer and 2D group frames are hidden, and the diagram editor's keyboard and double-click bindings are inactive. For custom rendering, `perspective(options)` returns a DOM-independent point projector. It returns `{ x, y, z, scale }` or `undefined` for a clipped point. SVG presentation needs no additional package or GPU runtime.

Try the [interactive knowledge cloud](./examples#editable-mind-map).

## Linked diagrams

For a diagram showing a slice of a larger graph, pass a `navigation` object to `mountControls`. One `GraphNavigator` belongs to the surrounding workspace. Keep it alive while changing diagrams. The application supplies the search index, permission checks, graph resolution and the state to restore. A link can point at a graph, a node or an edge. A node can have several independent destinations.

```ts
import { GraphNavigator, type DiagramNavigation } from '@avensio/diagrams'

const navigator = new GraphNavigator(async (hit, saved, signal) => {
  // Check project access and revision before replacing the current view.
  const scene = await workspace.resolveGraph(hit.target, signal)
  signal.throwIfAborted()
  await workspace.show(scene, saved)
})

const navigation: DiagramNavigation = {
  navigator,
  current: () => workspace.selection(), // GraphHit including revision
  capture: () => workspace.snapshot(), // filters, camera and selection
  hasLinks: id => workspace.linkedVertices.has(id),
  links: (id, offset, signal) => workspace.destinations(id, offset, signal),
  search: (query, scope, offset, signal) => workspace.search(query, scope, offset, signal)
}
diagram.mountControls({ navigation })
```

For fixed destinations pass `references: new Map([['vertex-1', [hit]]])` in place of `hasLinks` and `links`. The view search stays local. For the other scopes (`graph` and `linked`) return a `GraphPage` with `items`, `offset` and `total`. The control shows the first item at the requested offset. Each item carries `label`, `graphLabel` and `target` with `graphId`, optional `revision`, `nodeId` and `edgeId`. Only activation loads the destination. Refresh badges with `diagram.refreshNavigation()` after the link index arrives. Use `diagram.reveal(nodeId, otherEndpoint, edgeId)` after rendering to center and highlight a target without changing the domain selection.

Call `navigator.open(navigation, hit)` to visit a target or pass a history index to restore a visit. Subscribe to `start`, `open`, `restore`, `error` and `reset` with `navigator.subscribe(listener)`. The return value unsubscribes. The last 40 visits live in memory. Call `navigator.reset()` on workspace changes to cancel resolution and discard history. For spatial views save `orbit.pose()` and `diagram.viewport.snapshot()`, then call `orbit.restorePose(pose)` before `diagram.viewport.restore(snapshot)`.
