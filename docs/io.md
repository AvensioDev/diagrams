# Import and export

Open a graph, edit it and download it in another format in the [interactive example](./examples#import-and-export). One installation includes `DiagramIO` and the readers and writers from [Graph IO](https://docs.avensio.de/packages/graph/docs/io). The main renderer bundle stays independent of the parsers.

```sh
pnpm add @avensio/diagrams
```

## Open, edit and save

Add a host and two controls to your page.

```html
<input id="open" type="file" aria-label="Open diagram">
<button id="save" type="button">Save as draw.io</button>
<div id="diagram"></div>
```

Use a TypeScript module. The default card styles ship with `Diagram`.

```ts
import { Diagram } from '@avensio/diagrams'
import { DiagramIO, downloadDiagram, type DiagramImport } from '@avensio/diagrams/io'

const io = new DiagramIO()
const host = document.querySelector<HTMLElement>('#diagram')!
const open = document.querySelector<HTMLInputElement>('#open')!
let view: Diagram

function show({ graph, layout, warnings }: DiagramImport) {
  const next = new Diagram(host, graph, { layout })
  if (![...graph.vertices].some(v => v.point)) next.arrangeLayered()
  next.enableEditing()
  view?.dispose()
  view = next
  for (const warning of warnings) console.warn(warning)
}

show(await io.read('digraph { Design -> Review [label="2 days later"] }'))

open.addEventListener('change', async () => {
  const file = open.files?.[0]
  if (!file) return
  try {
    show(await io.readFile(file))
  } catch (error) {
    console.error(error)
  }
})

document.querySelector('#save')!.addEventListener('click', async () => {
  const result = await io.write(view, 'drawio')
  downloadDiagram(result, 'workflow.drawio')
})
```

Double-click a card to rename it. Drag it to a new position, then save. `read` and `readFile` construct a fresh `Graph`. The caller decides when to replace the previous view. Missing endpoints, invalid numbers and duplicate IDs reject the read. Edges may appear before their endpoints.

Use `io.write(view, formatId)` for the nodes that pass the view filter, their connecting edges and the current card coordinates and dimensions. Use `io.write(view.graph, formatId)` for all graph members and their stored `vertex.point` coordinates. Neither call changes the layout, selection or viewport. An undirected edge occupies two adjacency entries in the graph and one connection in a file.

The adapters exchange graph titles, node and edge titles, endpoints and supported metadata. The graph supplies the titles even when a renderer shows a different caption. Arbitrary application `data`, HTML cards, CSS, menu callbacks, additional diagrams and camera state stay in the application. For an image of the rendered view, use `downloadSVG` or `downloadPNG` from the main entry.

## Formats and file metadata

Choose `graphml`, `yworks`, `drawio`, `dot`, `plantuml` or `tikz`. Check the [format table, limits and supported subsets](https://docs.avensio.de/packages/graph/docs/io#format-support) before converting. Inspect `warnings` on both import and export. A PlantUML mind map needs a single rooted tree, for example.

The shared registry checks the content first, then an unambiguous file extension or MIME type. Supply a format ID to override detection. Use `io.readFile(file, { format: 'drawio', page: 1 })` for the second page.

File coordinates become `vertex.point`. Pass `result.layout` to restore the saved dimensions. `diagram.edgePortsOf(edge)` reads an explicit application mapping first, then the diagram's stored IDs or the imported `edge.ports`. Define the matching [port schema](./editing) in the application. A file cannot define connection permissions or supply executable renderers.

## Share a registry

`@avensio/diagrams/io` re-exports `GraphIO` and its adapter types. Pass a registry to `new DiagramIO(registry)` to share the same adapters with code that runs without the editor. Registration on either instance is visible to the other. A separate `new DiagramIO()` has its own registry.

```ts
import { Diagram } from '@avensio/diagrams'
import { DiagramIO, GraphIO, diagramImport, type GraphFormat } from '@avensio/diagrams/io'

const registry = new GraphIO()
const io = new DiagramIO(registry)
const titles: GraphFormat = {
  id: 'titles', name: 'Titles', extensions: ['txt'], mime: 'text/plain',
  write: ({ nodes }) => nodes.map(node => node.title).join('\n'),
}
registry.register(titles)

const input = await registry.read('digraph { Plan -> Review }')
const { graph, layout } = diagramImport(input)
const view = new Diagram(document.querySelector<HTMLElement>('#diagram')!, graph, { layout })
console.log((await io.write(view, 'titles')).text)
```

`diagramImport(input)` adapts an already parsed result. The editor receives the same graph object. When the editor opens the file itself, `io.read` and `io.readFile` already include this step.

See [how to add a reader or writer](https://docs.avensio.de/packages/graph/docs/io#add-a-format), the [typed interchange API](./api/@avensio/namespaces/io/README) and the [interactive example](./examples#import-and-export).
