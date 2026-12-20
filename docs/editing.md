# Build an editable diagram

Start with an HTML host that has room for a canvas. The editor, viewport and overlay are independent. Turn on the parts your application needs.

```html
<div id="process"></div>
<style>
  #process { position: relative; padding-block: 56px 132px; }
  #process .av-diagram { width: 100%; height: 340px; }
  #process button:not([data-control]) { border: 0; border-radius: 6px; padding: 8px 14px; cursor: pointer; color: white; background: #18594f; }
  #process .task-card { display: grid; place-content: center; height: 100%; color: #173c36; font: 16px/1.4 system-ui, sans-serif; }
  #process .task .av-card { fill: #e3f6ef; }
</style>
```

## Define cards, ports and connections

A schema looks up the graph's `vertex.type` and `edge.type`. Store application data on vertices, build ordinary HTML for the card face and let the view position its pins. This editor accepts connections between matching port types and rejects cycles.

```ts
import { Diagram, type DiagramSchema, type Vertex } from '@avensio/diagrams'

type Task = { team: string }

const schema: DiagramSchema<Vertex<Task>> = {
  dag: true,
  nodes: {
    task: {
      title: 'New task', width: 180, height: 84, className: 'task',
      ports: [
        { id: 'input', label: 'Incoming', direction: 'input', type: 'work' },
        { id: 'done', label: 'Done', direction: 'output', type: 'work' },
      ],
      render(vertex) {
        const card = document.createElement('article')
        card.className = 'task-card'
        const title = document.createElement('strong')
        title.textContent = vertex.title
        const team = document.createElement('small')
        team.textContent = vertex.data?.team ?? ''
        card.append(title, team)
        return card
      },
    },
  },
  edges: { handoff: { start: 'circle', end: 'arrow' } },
}

const host = document.querySelector<HTMLElement>('#process')!
const flow = new Diagram<Task>(host, {
  schema,
  keyboardNavigation: true,
  autoConnect: { type: 'handoff' },
  validateConnection: ({ from, to }) => from.port.type === to.port.type || 'Choose a compatible input',
})
const design = flow.addNode({ type: 'task', title: 'Design', data: { team: 'Studio' } })
const proof = flow.addNode({ type: 'task', title: 'Check proof', data: { team: 'Print' } })
const link = { type: 'handoff', ports: { from: 'done', to: 'input' } }
flow.connect(design, proof, link)
flow.arrangeDag({ spacingX: 120 })
flow.enableViewport()
flow.select(proof)
```

Call `flow.portsOf(vertex)` to resolve a static list or a `ports(vertex)` function. A pin keeps its identity when its label changes. Top-level `layout`, `ports`, `nodeClass`, `renderNode`, `edgeClass` and `edgeEndings` can override schema defaults. A single `renderNode` or a `VertexEmitter` also works without a schema.

`addNode` returns an actual graph vertex. Its optional `position` sets the initial top-left coordinates in this view. `connect` returns a graph edge and exposes named endpoints as `edge.ports` and `edge.data.diagramPorts`. Imported edges carry the IDs in `edge.ports`. Use `diagram.edgePortsOf(edge)` to include application overrides. Call `canConnect(from, to, spec)` for `true` or a rejection message. Invalid connections throw `RangeError` before inserting an edge. `disconnect(edge)` also removes the matching reverse entry of an undirected pair.

For custom storage, supply `edgePorts` and `onConnect` as in the [photo example](./examples#connect-named-ports). An explicit `onConnect` takes precedence over `autoConnect`. Without either option, the pins are read-only. Programmatic `connect` checks named endpoints and the validator when `spec.ports` is present. A connection without `ports` joins the cards directly.

### Direction and appearance

| Intent | Configuration |
| --- | --- |
| Directed edge | `{ directed: true }` is the default for new edges |
| Undirected relationship | `{ directed: false }` creates the graph's pair of adjacency entries and draws one relationship |
| Arrow at both ends | `{ start: 'arrow', end: 'arrow' }` changes the symbols only |
| Association or ownership | Choose `none`, `arrow`, `triangle`, `circle` or `diamond` independently at each end |
| Acyclic data flow | `schema.dag: true` checks the supplied graph and prevents cycles, self-links and undirected connections in the diagram API |
| Feedback loop | Leave `dag` unset and call `arrangeLayered()` |

Pass `directed` to `connect` to override the edge type's creation default. The existing `directed(edge)` callback controls automatic arrow visibility. Explicit endings take precedence. Navigation and traversal follow the underlying graph, including both directions of an undirected relationship. The DAG check covers paths through hidden nodes. Direct calls to `flow.graph` remain under application control. Use `flow.connect` for guarded edits.

## Bind commands to the selection

Continue with the same `flow` and `link`. The child factory decides what a new card contains and how to connect it. A menu, a toolbar and the keyboard can all call the same commands.

```ts
const editor = flow.enableEditing({
  shortcuts: { addChild: 'Tab', rename: 'F2', deleteSelection: 'Delete' },
  addChild(parent) {
    return { type: 'task', data: { team: parent.data?.team ?? 'Studio' }, edge: link }
  },
  drag: {
    onMove(positions) {
      for (const [vertex, point] of positions) console.log(vertex.uuid, point)
    },
  },
  onChange(edit) { console.log(edit.kind) },
})

const add = document.createElement('button')
add.type = 'button'
add.textContent = 'Add child'
add.onclick = () => editor.execute('addChild')
flow.mountControls({ slots: { topLeft: add } })
```

| Gesture | Behaviour |
| --- | --- |
| Click, Enter or Space | Select the focused card |
| Shift + click or Shift + Space | Toggle membership in the selection |
| Drag on the background | Select intersecting cards |
| Drag a card | Move it, or move all selected cards if it belongs to the selection |
| Ctrl + right-drag | Move the selection and its visible descendants together |
| Right-drag or middle-drag | Pan the viewport |
| Tab on one selected card | Add a child and start editing its title |
| Double-click or F2 | Rename a card |
| Enter, Shift + Enter, Escape in the title | Save, insert a line break, or cancel |
| Delete | Remove precisely the selection and incident edges |
| Escape outside the title | Cancel movement or clear the selection |

The editor listens inside its own SVG. It leaves text fields, buttons, links, ports and nested diagrams alone. Mark another interactive region with `data-diagram-interactive`. Press Escape to clear a selection before tabbing through the canvas. Remap a shortcut to a chord such as `'Ctrl+Enter'` or set the binding to `false` to leave Tab available. A command set to `false` at the top level, such as `deleteSelection: false`, is also disabled for `execute`.

`editor.addChild(parent)` creates and selects a child without starting a text edit. The factory can return `false` for a leaf. Use `beginRename(vertex)`, `rename(vertex, title)` and `deleteSelection()` for direct actions. Use `readTitle` and `rename` together for labels stored in application data. A `deleteSelection(vertices)` override owns the removal policy. The default keeps unselected descendants. For a subtree command, first call `flow.selectMany(flow.branch(flow.selectedVertices))`.

## Movement and persistence

For a movable diagram without editing commands, call `enableDragging({ canMove, onMove })`. The returned function unbinds movement. Set `descendants: false` to disable the Ctrl gesture. With the full editor, pass the same options under `drag` or set `drag: false`.

`positionOf(vertex)` returns current diagram coordinates. `setPositions(new Map([[vertex, { x: 80, y: 120 }]]))` moves cards, pins, group frames and links together. It preserves zoom, card DOM and selection. `branch(roots)` includes the roots and follows outgoing visible edges, visiting a shared descendant or cycle only once. `onMove` receives final positions once per completed drag. Escape, a cancelled pointer and loss of window focus undo the gesture.

Positions belong to the view. Persist them by vertex ID in your application and pass them back through `layout` or `setPositions`. `resetLayout()` returns to the layout callback and graph coordinates. Use `graph.on` for graph mutations and `onChange` for editor commands. A second call to `enableEditing` replaces the editor. Call `editor.dispose()` to return to viewing mode or `flow.dispose()` to release the entire diagram.

Try the [editable garden](./examples#editable-mind-map) and [grouped system](./examples#system-architecture), or [customize the controls and 3D view](./spatial).
