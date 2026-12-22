# @avensio/diagrams

Draw and edit a graph in SVG with custom HTML cards, typed ports, layout commands and an optional 3D view. Each call to `diagram.createSubdiagram(host)` creates an empty graph with its own vertices and edges. Use `diagram.createView(host, predicate)` to display a filtered view of an existing graph. Each display controls its own layout, selection, cards and menus.

```sh
pnpm add @avensio/diagrams
```

```ts
import { Diagram } from '@avensio/diagrams'

const diagram = new Diagram(document.getElementById('diagram')!, {
  onSelect: vertex => console.log(vertex.uuid),
})
const start = diagram.addNode({ title: 'Start' })
const review = diagram.addNode({ title: 'Review' })
const edge = diagram.connect(start, review, { title: '2 days later' })
diagram.arrangeHierarchy(start, { direction: 'down', spacingY: 96 })
diagram.setHighlight({ vertices: [start, review], edges: [edge] })
```

Create the view after the host mounts and call `diagram.dispose()` on teardown. Graph events refresh the SVG. After assigning data or changing external layout state, call `diagram.render()`. An existing graph can be passed as the second constructor argument.

Use `arrangeHierarchy(root, options)` to position a branch in the current view. It follows outgoing edges and uses the rendered card sizes. Choose `right`, `left`, `up` or `down`. After selecting a node, `diagram.arrangeDescendants('down')` arranges its branch. To center sibling rows across all branches, call `diagram.orderHierarchically2()`. Applications can also keep their own coordinates or supply a `layout` callback.

## Add editing, controls and 3D

The [overlay controls](https://docs.avensio.de/packages/diagrams/docs/spatial#search-hierarchy-and-full-screen) can search nodes and edges, arrange a hierarchy and open the diagram in full screen. Each corner accepts a [declarative legend](https://docs.avensio.de/packages/diagrams/docs/spatial#declarative-legends) with line patterns, symbols and CSS colors. Pass a `GraphNavigator` through `mountControls({ navigation })` to [link diagrams](https://docs.avensio.de/packages/diagrams/docs/spatial#linked-diagrams) and restore a previous camera and selection.

The package supplies the graph and embeds the default styles. Give the diagram's host a height and set `.av-diagram` to `width: 100%; height: 100%` for a fixed canvas. Continue with the diagram above.

```ts
diagram.enableViewport()
const editor = diagram.enableEditing({
  shortcuts: { addChild: 'Tab', rename: 'F2', deleteSelection: 'Delete' },
  drag: { onMove: positions => console.log(positions) },
})
diagram.mountControls()
diagram.select(start)
editor.rename(start, 'Request received')
```

Drag a card or a selection. Ctrl + right-drag moves visible descendants too. Tab adds a child to the selected card. Double-click to edit, Enter to save or Escape to cancel. Delete removes the current selection and incident edges. Use `enableDragging()` alone to keep the graph read-only.

Define type-specific renderers, sizes and pins with `schema.nodes`. Set `schema.edges` to choose directions and symbols at either end. Set `schema.dag` to guard new connections. `addNode` and `connect` return graph objects. Set `autoConnect: true` for direct port editing or supply `onConnect` for custom logic. [Typed editor example](https://docs.avensio.de/packages/diagrams/docs/editing)

Call `const orbit = diagram.enableOrbit()` to rotate the same graph with the mouse. Supply world coordinates through `position` or let the view arrange a sphere. Call `orbit.dispose()` to restore the previous 2D view. [Camera and overlay slots](https://docs.avensio.de/packages/diagrams/docs/spatial)

## Directed graphs and cycles

Call `diagram.arrangeLayered()` for directed graphs with branches, joins or feedback loops. Try adding a return path to the example above.

```ts
diagram.connect(review, start, { title: 'Needs edits' })
diagram.arrangeLayered({ direction: 'right', spacingX: 152 })
diagram.fitToContent()
```

Return paths, self-loops and shortcuts travel outside the cards. The graph keeps its original coordinates, edges and directions. For strict cycle detection, `diagram.arrangeDag()` throws a `RangeError` on cyclic input. The pure functions `layoutLayered` and `layoutDag` return coordinates without a DOM. [Layout guide](https://docs.avensio.de/packages/diagrams/docs/layouts#layered-layouts) · [Review loop](./examples/loop.ts)

Set `keyboardNavigation: true` for arrow-key navigation between cards. Display a status and optional progress fraction with `nodeStatus`.

## Connect ports and highlight a path

Give each port a stable `id` and a display `label`. The application maps each edge to its two port IDs with `edgePorts` and commits edits in `onConnect`. Return `true` or a reason from `validateConnection`. The diagram checks each visible candidate during the gesture and checks the chosen pair again before submission.

Click two pins, drag between them, or focus each with Tab and press Enter or Space. A check marks a valid destination. Hover or focus a cross to read the reason. Escape cancels. To focus a particular input, call `diagram.getPort(vertex.uuid, 'input', 'a')?.focus()`.

Pass graph objects or UUIDs to `diagram.setHighlight({ vertices: [start, review], edges: [edge] })`. Call `diagram.clearHighlight()` to remove the trace. Both operations preserve selection, keyboard focus, zoom and card positions.

The [photo comparison example](./examples/ports.ts) shows a shared source, two named inputs, a shortcut and an upstream trace. [Port API](https://docs.avensio.de/packages/diagrams/docs/api#ports-and-connection-requests) · [Interactive example](https://docs.avensio.de/packages/diagrams/docs/examples#connect-named-ports)

Read the current magnification with `diagram.viewport.zoomFactor` or set it with `diagram.viewport.setZoomFactor(2)` for 200%. Each subdiagram and filtered view zooms independently.

## Selection and context menus

Shift-click or press Shift+Space to toggle a card in the selection. With two or more cards selected, only `selectionContextMenu(vertices, target)` supplies actions. For single targets, use `contextMenu(target)`. Returning no actions keeps the diagram free of menus. The browser menu stays suppressed inside the diagram, including during right-button panning. [Menu API](https://docs.avensio.de/packages/diagrams/docs/api#selection-and-context-menus) · [Example actions](./examples/selectionActions.ts)

Default styles are embedded. Set CSS variables on the host, use `nodeClass` and `edgeClass` for individual elements, or pass an HTML card renderer. A `VertexEmitter` can choose a renderer by node type.

## Import and export editable graphs

Save the live picture and its editable structure in **one SVG**. Open it in a browser or load it back into the editor. The nodes and edges carry their own IDs and connection details. No intermediate graph file is required.

```ts
import { Diagram } from '@avensio/diagrams'
import { DiagramIO } from '@avensio/diagrams/io'

const host = document.querySelector<HTMLElement>('#diagram')!
const view = new Diagram(host)
const design = view.addNode({ title: 'Design' })
const review = view.addNode({ title: 'Review' })
view.connect(design, review, { title: '2 days later' })
view.arrangeLayered({ spacingX: 176 })

const io = new DiagramIO()
const saved = await io.read(view.toSVG())
const reopened = new Diagram(host, saved.graph, saved)
reopened.enableEditing()
view.dispose()

document.querySelector('#save')!.addEventListener('click', () => reopened.exportSVG('review.svg'))
```

Add a `#diagram` container and a `#save` button to try the example. Pass a browser `File` to `io.readFile(file)` to reopen a download. The reader restores card geometry, connections, named ports and the 2D viewBox from editable SVGs exported by this package. Ordinary SVG illustrations lack this structure. Supply your own renderers and editing rules again. File markup never becomes live HTML.

The same installation includes GraphML, yEd GraphML, draw.io, Graphviz DOT, PlantUML mind maps and a LaTeX/TikZ subset. Use `io.write(view, 'svg')` for the picture or `io.write(view, 'drawio')` for a conversion. Inspect `warnings` when crossing formats. The main entry stays independent of the parsers. [Editor guide](https://docs.avensio.de/packages/diagrams/docs/io) · [Format support and custom adapters](https://docs.avensio.de/packages/graph/docs/io) · [File exchange example](./examples/exchange.ts)

## Playground

Run `pnpm install` and `pnpm dev` in the package checkout. Explore the [editable garden and 3D cloud](./examples/map.ts), [file exchange](./examples/exchange.ts), [grouped system architecture](./examples/network.ts), [named ports](./examples/ports.ts), [review loop](./examples/loop.ts), [decision tree](./examples/selection.ts) and [approval workflow](./examples/workflow.ts). All examples ship in the tarball. [API and interactive examples](https://docs.avensio.de/packages/diagrams/docs/)
