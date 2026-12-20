# Import and export

Open a graph, edit it and download it in another format in the [interactive example](./examples#import-and-export). The file adapters live under `@avensio/diagrams/io`. The renderer entry stays independent of the parsers. One installation includes both.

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

## Format support

Both reading and writing are available for the following IDs. Check `result.warnings` before committing a conversion. Choose GraphML to preserve stable IDs, parallel edges, mixed directions, weights, types, port pairs and XYZ coordinates across a read/write cycle.

| ID | Files | Supported content and boundaries |
| --- | --- | --- |
| `graphml` | `.graphml`, `.xml` | [GraphML](https://docs.yworks.com/graphml/schema-doc/) nodes, edges, defaults and per-edge direction. Keys resolve through `attr.name`. ID-only nodes display their ID. Nested graphs, hyperedges and external graphs are unsupported. |
| `yworks` | `.graphml` | The same reader also recognizes [yWorks GraphML](https://docs.yworks.com/yfiles/doc/developers-guide/graphml.html) node geometry, node labels and edge labels. The writer emits shape nodes and polyline edges with basic styling. |
| `drawio` | `.drawio`, `.xml` | [draw.io XML](https://www.drawio.com/docs/reference/file-format/) including raw `mxGraphModel`, wrappers and compressed pages. The writer produces uncompressed editable XML. HTML becomes plain text. Groups flatten to absolute positions. Connectors require two vertex endpoints. |
| `dot` | `.dot`, `.gv` | [Graphviz DOT](https://graphviz.org/doc/info/lang.html) through the [ts-graphviz AST parser](https://ts-graphviz.github.io/docs/ts-graphviz/guides/using-ast/). Handles chained edges, grouped endpoints, defaults, isolated nodes and flattened subgraphs. Mixed graphs use `digraph` with `dir=none` for undirected connections. DOT Y increases upwards. |
| `plantuml` | `.puml`, `.plantuml` | One rooted [PlantUML mind map](https://plantuml.com/mindmap-diagram). Reads repeated `*`, `#` or `+`/`-` level markers. Writes star levels. Titles and parentage survive. IDs regenerate. Multiple parents, cycles, undirected links and disconnected trees prevent export. |
| `tikz` | `.tex`, `.tikz` | A single [TikZ picture](https://tikz.dev/tikz-shapes) with one named `\node … at (x,y) {title};` or straight `\draw` per line. Supports the numeric Java generator output, simple edge captions and arrow direction. The writer escapes plain text and keeps IDs in comments. General TeX programs are outside this subset. |

The supported fields are deliberately narrower than each editor's full document model. A different tool can discard extra properties when it saves a file. Keep original files when preserving styling or unknown fields matters. The readers never deserialize Java objects, evaluate TeX or expand PlantUML directives.

### Format and page selection

`read(text, { format: 'graphml' })` explicitly selects a reader. Otherwise the first matching content signature wins, followed by a unique filename extension and a unique MIME type. Standalone XML has no single diagram meaning. `io.detect(text, hints)` lets a UI inspect the chosen format. `io.formats` supplies names, file extensions, MIME types and available directions.

The `page` option selects one draw.io page or one top-level GraphML graph. Indices start at zero. The default is the first page. Warnings identify the selected page of a multi-page document. Each export writes one diagram.

```ts
import { DiagramIO } from '@avensio/diagrams/io'

const io = new DiagramIO()
const pages = '<graphml><graph edgedefault="directed"/>' +
  '<graph edgedefault="directed"><node id="second"/></graph></graphml>'
const result = await io.read(pages, { page: 1 })
const dot = await io.write(result.graph, 'dot')
console.log(dot.text, result.warnings)
```

Text conversion works without a browser DOM. In Node.js, pass UTF-8 content from `readFile` in `node:fs/promises` to `io.read` and save `result.text` with `writeFile`. The browser helper `io.readFile` accepts a `Blob` or `File`. Compressed draw.io pages need `DecompressionStream('deflate-raw')`. Input and inflated pages are each limited to 8 MiB, with up to 25,000 nodes, 50,000 logical edges and 128 XML levels. XML document types are rejected. For untrusted files, keep imported labels in text fields and validate application-specific constraints before attaching a custom renderer.

### Ports and layout

`read` places file coordinates in `vertex.point` and exposes optional sizes through `result.layout(vertex)`. Pass the callback to the view, then apply a new layout only when needed. A view export reads paired IDs from `diagram.edgePortsOf(edge)`. A graph export reads `edge.data.diagramPorts`. Define the matching [port schema](./editing) in the application. The file adapter cannot infer permissions, node renderers or valid port combinations.

## Add a format

Implement a reader, a writer or both. This example accepts an ordered text list and creates a chain. The reverse operation exports the current titles in insertion order. Register it only for the application that needs it.

```ts
import { DiagramIO, type DiagramFormat } from '@avensio/diagrams/io'

const steps: DiagramFormat = {
  id: 'steps',
  name: 'Step list',
  extensions: ['steps'],
  mime: 'text/x-steps',
  read(text, out) {
    const titles = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean)
    titles.forEach((title, i) => {
      out.node({ id: String(i), title })
      if (i > 0) out.edge({ from: String(i - 1), to: String(i) })
    })
  },
  write({ nodes, warn }) {
    warn('Only the ordered titles are saved.')
    return nodes.map(n => n.title.replace(/\r?\n/g, ' ')).join('\n')
  },
}

const io = new DiagramIO().register(steps)
const result = await io.read('Plan\nReview\nRelease', { fileName: 'tasks.steps' })
console.log((await io.write(result.graph, 'steps')).text)
```

`new DiagramIO([steps])` enables just that adapter. Add a `matches(text)` predicate for automatic recognition without a filename. If a dialect shares an existing signature, import `diagramFormats` and put the more specific reader first with `new DiagramIO([dialect, ...diagramFormats])`. Each adapter needs a distinct ID.

Adapter methods may return promises. Call `out.setGraph({ id, title })` for document metadata, `out.node` and `out.edge` for content, and `out.warn` for a recoverable omission. Throw on invalid input. The registry validates IDs and resolves endpoints after reading. A writer receives a temporary snapshot with one record per logical edge.

Keep format-specific syntax in its own adapter. Prefer a maintained parser for complex grammars and map the parsed values to the reader calls above. Test an independently produced input file, a round trip and an unsupported case for each extension. A new dialect then needs changes only in the affected adapter and its fixtures.

[Typed interchange API](./api/@avensio/namespaces/io/README) · [Interactive example](./examples#import-and-export)
