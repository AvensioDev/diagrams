import { GraphIO, graphFormats, type GraphExport, type GraphFile, type GraphFormat, type GraphImport, type GraphReader, type GraphSource, type ReadOptions } from '@avensio/graph/io'
import type { DiagramOptions, EdgePorts, IEdge, IVertex, NodeBox, NodePosition } from '../index.js'
import { svg } from './svg.js'

export * from '@avensio/graph/io'
export { svg }
export type {
  GraphExport as DiagramExport,
  GraphReader as DiagramReader, GraphWriter as DiagramWriter,
} from '@avensio/graph/io'

/** A graph adapter may also exchange view-specific settings and artwork. */
export interface DiagramFormat extends GraphFormat {
  readView?(text: string, target: GraphReader): DiagramPresentation | Promise<DiagramPresentation>
  writeView?(source: ViewSource): string | Promise<string>
}

export const diagramFormats: readonly DiagramFormat[] = Object.freeze([svg, ...graphFormats])

/** Declarative view settings recovered from a diagram file. */
export type DiagramPresentation = Pick<DiagramOptions<IVertex<unknown>, IEdge<unknown>>,
  'ports' | 'nodeGroup' | 'nodeStatus' | 'edgeEndings' | 'initialViewBox' | 'initialRouting'>

/** Pass the result as the options argument to new Diagram(host, result.graph, result). */
export interface DiagramImport extends GraphImport, DiagramPresentation {
  layout(vertex: IVertex<unknown>): Partial<NodeBox>
}

/** Only the visible subset and view-specific positions are needed for export. */
export interface ViewSource {
  readonly graph: GraphSource
  positionOf(vertex: IVertex<unknown>): NodePosition | undefined
  getNode(id: string): { box: NodeBox } | undefined
  edgePortsOf?(edge: IEdge<unknown>): EdgePorts | undefined
  toSVG?(): string
}

/** Mount a previously read graph without parsing it a second time. */
export function diagramImport(result: GraphImport): DiagramImport {
  return { ...result, layout: vertex => result.sizes.get(vertex.uuid!) ?? {} }
}

function storedPorts(edge: IEdge<unknown>): EdgePorts | undefined {
  return edge.data?.diagramPorts ?? edge.ports
}

function needsView(format: GraphFormat): never {
  throw new Error(`${format.name} export requires a rendered Diagram. Pass the view instead of view.graph.`)
}

/** Give view-only adapters a graph entry point when sharing a GraphIO. */
function forRegistry(format: DiagramFormat): DiagramFormat {
  if (!format.read && format.readView) {
    return { ...format, async read(text, out) { await format.readView!(text, out) } }
  }
  if (!format.read && !format.write && format.writeView) {
    return { ...format, write: () => needsView(format) }
  }
  return format
}

/** Adapt one GraphIO registry to live diagrams. Pass the same instance to share custom formats. */
export class DiagramIO {
  readonly graphIO: GraphIO

  constructor(formats: GraphIO | readonly DiagramFormat[] = diagramFormats) {
    this.graphIO = 'formats' in formats ? formats : new GraphIO(formats.map(forRegistry))
  }

  get formats(): DiagramFormat[] {
    return this.graphIO.formats
  }

  register(format: DiagramFormat) {
    this.graphIO.register(forRegistry(format))
    return this
  }

  detect(text: string, hints?: Pick<ReadOptions, 'fileName' | 'mime'>) {
    return this.graphIO.detect(text, hints)
  }

  private async open(read: (registry: GraphIO) => Promise<GraphImport>): Promise<DiagramImport> {
    const formats = this.formats
    if (!formats.some(f => f.readView)) return diagramImport(await read(this.graphIO))
    // Capture view settings per read. Never mutate the shared registry or
    // stash UI state on the graph, even when two files open concurrently.
    let adapter: DiagramFormat | undefined
    let presentation: DiagramPresentation | undefined
    const local = formats.map(format => {
      if (!format.readView) return format
      return { ...format, async read(text: string, out: GraphReader) {
        adapter = format
        presentation = await format.readView!(text, out)
      } }
    })
    const result = await read(new GraphIO(local))
    return { ...diagramImport(result), ...presentation, format: adapter ?? result.format }
  }

  /** Read file text or the current contents of an SVG element without moving it. */
  read(source: string | SVGSVGElement, options?: ReadOptions): Promise<DiagramImport> {
    return this.open(io => io.read(typeof source === 'string' ? source : new XMLSerializer().serializeToString(source), options))
  }

  readFile(file: GraphFile, options?: ReadOptions): Promise<DiagramImport> {
    return this.open(io => io.readFile(file, options))
  }

  async write(source: GraphSource | ViewSource, formatId: string): Promise<GraphExport> {
    const format = this.formats.find(f => f.id === formatId)
    if (format?.writeView) {
      if ('graph' in source) return { text: await format.writeView(source), format, warnings: [] }
      if (!format.write) needsView(format)
    }
    if (!('graph' in source)) return this.graphIO.write(source, formatId, { ports: storedPorts })
    return this.graphIO.write(source.graph, formatId, {
      node(vertex) {
        const box = source.getNode(vertex.uuid!)?.box
        if (!box) return false
        return { position: source.positionOf(vertex), width: box.width, height: box.height }
      },
      ports: edge => source.edgePortsOf ? source.edgePortsOf(edge) : storedPorts(edge),
    })
  }
}

/** Download a completed export in a browser. */
export function downloadDiagram(file: GraphExport, fileName = `diagram.${file.format.extensions[0]}`) {
  const link = document.createElement('a')
  link.download = fileName
  link.href = URL.createObjectURL(new Blob([file.text], { type: `${file.format.mime};charset=utf-8` }))
  try { link.click() } finally { setTimeout(() => URL.revokeObjectURL(link.href), 0) }
}
