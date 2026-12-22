# Import and export

Save an editable diagram as a single SVG. Open the file in a browser to see the picture or drop it into the [interactive example](./examples#import-and-export) to keep editing. The same installation includes six [Graph IO formats](https://docs.avensio.de/packages/graph/docs/io). The main renderer bundle stays independent of the parsers.

```sh
pnpm add @avensio/diagrams
```

## Save and reopen an SVG

`diagram.toSVG()` returns the SVG as text. `diagram.exportSVG('review.svg')` downloads it. To open the text, pass it to `DiagramIO.read`. The returned graph and options are ready for a new view.

```ts
import { Diagram } from '@avensio/diagrams'
import { DiagramIO } from '@avensio/diagrams/io'

const host = document.querySelector<HTMLElement>('#diagram')!
const view = new Diagram(host)
const design = view.addNode({ title: 'Design' })
const review = view.addNode({ title: 'Review' })
view.connect(design, review, { title: '2 days later' })
view.arrangeLayered({ spacingX: 176 })

const svgText = view.toSVG()
const saved = await new DiagramIO().read(svgText)
const reopened = new Diagram(host, saved.graph, saved)
reopened.enableEditing()
view.dispose()
```

You can also call `await io.read(view.svg)` on an existing, rendered SVG element. It stays in place. Use `view.toSVG()` when saving immediately after a graph edit so the renderer flushes pending updates first.

The SVG contains the rendered paths, markers, text, cards and embedded styles. The reader gets positions and sizes from the card rectangles. Attributes on the SVG groups carry stable IDs, titles, endpoints and other details the picture alone cannot express. There is no embedded JSON document, GraphML conversion or companion file.

| Part | What happens when you reopen the file |
| --- | --- |
| Graph | Titles, node and edge IDs, types, direction, weight and port pairs return in a fresh graph. Each undirected connection produces two adjacency entries. |
| Layout | The saved card positions become `vertex.point`. The import supplies card sizes, the 2D viewBox and layered routing. Moving a card recalculates its paths. |
| Presentation | The import restores named ports, group labels and membership, status, progress and both edge endings. Pass the entire result as the constructor's third argument. |
| 3D | The picture shows the current projection. Editing resumes in the underlying 2D layout, with a warning. |
| Application | Supply trusted renderers, data, themes, edge routing callbacks and validation rules again. HTML cards reopen with their graph titles by default. Selection and editing controls stay local. |

The file includes all cards that pass the view filter, even outside the camera, plus their graph titles and rendered content. Check custom cards for sensitive text, attributes or URLs before sharing. The exporter skips arbitrary graph `data` objects. For self-contained artwork, keep any extra styles and assets inside the SVG. Browser support for HTML inside `foreignObject` varies across image viewers.

Only editable SVGs from this renderer have the required structure. Keep the `data-av-diagram="1"` marker, layer classes, card rectangles and `data-*` attributes when optimizing a file. Ordinary illustrations and older image-only exports lack connection metadata. The reader rejects these files. It reads a single page, rejects DTDs and never inserts file markup, CSS or scripts into the page.

## Open, edit and download files

Add a host and two controls to your page.

```html
<input id="open" type="file" aria-label="Open diagram">
<button id="save" type="button">Save as SVG</button>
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

function show(result: DiagramImport) {
  const next = new Diagram(host, result.graph, result)
  if (![...result.graph.vertices].some(v => v.point)) next.arrangeLayered({ spacingX: 176 })
  next.enableEditing()
  view?.dispose()
  view = next
  for (const warning of result.warnings) console.warn(warning)
}

show(await io.read('digraph { Design -> Review [label="2 days later"] }'))

open.addEventListener('change', async () => {
  const file = open.files?.[0]
  if (!file) return
  try {
    show(await io.readFile(file))
  } catch (error) {
    console.error(error)
  } finally {
    open.value = ''
  }
})

document.querySelector('#save')!.addEventListener('click', async () => {
  const result = await io.write(view, 'svg')
  downloadDiagram(result, 'workflow.svg')
})
```

Double-click a card to rename it. Drag it to a new position, then save. `read` and `readFile` validate the new graph before the application replaces the current view. Missing endpoints, invalid numbers and duplicate IDs reject the read. Edges may appear before their endpoints. Input is limited to 8 MiB, 25,000 nodes and 50,000 logical edges.

## Formats and file metadata

Use `io.write(view, 'svg')` for the live picture. An SVG needs a rendered diagram. For `graphml`, `yworks`, `drawio`, `dot`, `plantuml` and `tikz`, choose the source according to what you want to exchange.

- `io.write(view, 'drawio')` includes the nodes that pass the view filter, their connections and the current card coordinates and dimensions.
- `io.write(view.graph, 'drawio')` includes all graph members and their stored `vertex.point` coordinates.

These calls preserve the layout, selection and viewport. The six graph adapters exchange graph titles, node and edge titles, endpoints and supported metadata. Custom display labels, HTML, CSS and camera state stay in the application. Check the [format table, limits and supported subsets](https://docs.avensio.de/packages/graph/docs/io#format-support) before converting. Inspect `warnings` on both import and export. A PlantUML mind map needs a single rooted tree, for example.

The shared registry checks the content first, then an unambiguous file extension or MIME type. Supply a format ID to override detection. Use `io.readFile(file, { format: 'drawio', page: 1 })` for the second page.

File coordinates become `vertex.point`. Pass `result.layout` to restore the saved dimensions. `diagram.edgePortsOf(edge)` reads an explicit application mapping first, then the diagram's stored IDs or the imported `edge.ports`. For formats that only carry port IDs, supply the matching [port schema](./editing) in the application. A file cannot define connection permissions or supply executable renderers.

## Share a registry

`new DiagramIO()` includes the SVG adapter and the six graph formats. Pass an explicit list or a `GraphIO` instance to choose the exact set of adapters. Registration on either instance is visible to the other. Add `svg` explicitly when sharing a plain graph registry. For export menus, list formats that provide `write` or `writeView`.

For custom diagram formats, `DiagramFormat.readView(text, target)` fills the same graph reader and returns presentation settings such as ports and routing. `writeView(source)` receives the live view. A graph-only call can use a separate `write` function when the format supports it. Register view adapters through `io.register` to make the graph reader available on the shared registry.

```ts
import { Diagram } from '@avensio/diagrams'
import { DiagramIO, GraphIO, diagramImport, svg, type GraphFormat } from '@avensio/diagrams/io'

const registry = new GraphIO()
const io = new DiagramIO(registry).register(svg)
const titles: GraphFormat = {
  id: 'titles', name: 'Titles', extensions: ['txt'], mime: 'text/plain',
  write: ({ nodes }) => nodes.map(node => node.title).join('\\n'),
}
registry.register(titles)

const input = await registry.read('digraph { Plan -> Review }')
const { graph, layout } = diagramImport(input)
const view = new Diagram(document.querySelector<HTMLElement>('#diagram')!, graph, { layout })
console.log((await io.write(view, 'titles')).text)
```

`diagramImport(input)` adapts an already parsed graph result. The editor receives the same graph object. Open SVG through `io.read` or `io.readFile` to recover the view settings along with the graph.

See [how to add a reader or writer](https://docs.avensio.de/packages/graph/docs/io#add-a-format), the [typed interchange API](./api/@avensio/namespaces/io/README) and the [interactive example](./examples#import-and-export).
