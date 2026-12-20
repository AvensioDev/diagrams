import { GraphIO, type GraphExport, type GraphFile, type GraphFormat, type GraphImport, type GraphSource, type ReadOptions } from '@avensio/graph/io'
import type { EdgePorts, IEdge, IVertex, NodeBox, NodePosition } from '../index.js'

export * from '@avensio/graph/io'
export { graphFormats as diagramFormats } from '@avensio/graph/io'
export type {
  GraphExport as DiagramExport, GraphFormat as DiagramFormat,
  GraphReader as DiagramReader, GraphWriter as DiagramWriter,
} from '@avensio/graph/io'

/** Geometry for the Diagram constructor. Positions are already on vertex.point. */
export interface DiagramImport extends GraphImport {
  layout(vertex: IVertex<unknown>): Partial<NodeBox>
}

/** Only the visible subset and view-specific positions are needed for export. */
export interface ViewSource {
  readonly graph: GraphSource
  positionOf(vertex: IVertex<unknown>): NodePosition | undefined
  getNode(id: string): { box: NodeBox } | undefined
  edgePortsOf?(edge: IEdge<unknown>): EdgePorts | undefined
}

/** Mount a previously read graph without parsing it a second time. */
export function diagramImport(result: GraphImport): DiagramImport {
  return { ...result, layout: vertex => result.sizes.get(vertex.uuid!) ?? {} }
}

function storedPorts(edge: IEdge<unknown>): EdgePorts | undefined {
  return edge.data?.diagramPorts ?? edge.ports
}

/** Adapt one GraphIO registry to live diagrams. Pass the same instance to share custom formats. */
export class DiagramIO {
  readonly graphIO: GraphIO

  constructor(formats: GraphIO | readonly GraphFormat[] = new GraphIO()) {
    this.graphIO = 'formats' in formats ? formats : new GraphIO(formats)
  }

  get formats() {
    return this.graphIO.formats
  }

  register(format: GraphFormat) {
    this.graphIO.register(format)
    return this
  }

  detect(text: string, hints?: Pick<ReadOptions, 'fileName' | 'mime'>) {
    return this.graphIO.detect(text, hints)
  }

  async read(text: string, options?: ReadOptions): Promise<DiagramImport> {
    return diagramImport(await this.graphIO.read(text, options))
  }

  async readFile(file: GraphFile, options?: ReadOptions): Promise<DiagramImport> {
    return diagramImport(await this.graphIO.readFile(file, options))
  }

  write(source: GraphSource | ViewSource, formatId: string): Promise<GraphExport> {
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
