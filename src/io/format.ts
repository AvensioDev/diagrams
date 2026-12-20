import type { Graph, IEdge, IVertex } from '@avensio/graph'
import type { DiagramEdgeSpec, NodePosition } from '../schema.js'
import type { EdgePorts } from '../ports.js'
import type { NodeBox } from '../svg.js'

/** One node at the file boundary. IDs are local to the input document. */
export interface FileNode {
  id: string
  title?: string
  type?: string
  position?: NodePosition
  width?: number
  height?: number
}

/** One logical connection, including for undirected graphs. */
export interface FileEdge extends DiagramEdgeSpec {
  id?: string
  from: string
  to: string
  weight?: number
}

/** A fresh destination for each read. Edges may precede their endpoints. */
export interface DiagramReader {
  /** Zero-based page or graph index. */
  readonly page: number
  setGraph(properties: { id?: string, title?: string }): void
  node(node: FileNode): void
  edge(edge: FileEdge): void
  warn(message: string): void
}

/** A snapshot for a writer, independent of the lifetime of the live view. */
export interface DiagramWriter {
  readonly id: string
  readonly title: string
  readonly nodes: readonly (FileNode & { title: string })[]
  readonly edges: readonly (FileEdge & { id: string, title: string, directed: boolean, weight: number })[]
  warn(message: string): void
}

/** Implement either direction or both. Register trusted adapters on a local DiagramIO. */
export interface DiagramFormat {
  readonly id: string
  readonly name: string
  /** File suffixes without dots. The first is the preferred download suffix. */
  readonly extensions: readonly string[]
  readonly mime: string
  matches?(text: string): boolean
  read?(text: string, target: DiagramReader): void | Promise<void>
  write?(source: DiagramWriter): string | Promise<string>
}

export interface ReadOptions {
  /** Overrides automatic content, filename and MIME detection. */
  format?: string
  fileName?: string
  mime?: string
  page?: number
}

export interface DiagramImport {
  graph: Graph
  format: DiagramFormat
  warnings: readonly string[]
  /** Pass to the Diagram constructor to restore optional card dimensions. */
  layout(vertex: IVertex<unknown>): Partial<NodeBox>
}

export interface DiagramExport {
  text: string
  format: DiagramFormat
  warnings: readonly string[]
}

/** Accept Graph subclasses and custom vertex/edge types without a DOM dependency. */
export interface GraphSource {
  readonly uuid?: string
  readonly title?: string
  readonly vertices: Iterable<IVertex<unknown>>
  readonly edges: Iterable<IEdge<unknown>>
}

/** Supplying a Diagram exports the view's subset and current coordinates. */
export interface ViewSource {
  readonly graph: GraphSource
  positionOf(vertex: IVertex<unknown>): NodePosition | undefined
  getNode(id: string): { box: NodeBox } | undefined
  edgePortsOf?(edge: IEdge<unknown>): EdgePorts | undefined
}
