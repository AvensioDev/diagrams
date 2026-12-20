import type { IEdge, IVertex } from '@avensio/graph'
import type { DiagramPort, EdgePorts } from './ports.js'
import type { DiagramPoint } from './point.js'

export type EdgeEnding = 'none' | 'arrow' | 'triangle' | 'circle' | 'diamond'

/** Symbols are visual. A second arrow does not add a reverse edge. */
export interface EdgeEndings {
  start?: EdgeEnding
  end?: EdgeEnding
}

export interface DiagramNodeType<V> {
  title?: string
  width?: number
  height?: number
  className?: string
  ports?: readonly DiagramPort[] | ((vertex: V) => readonly DiagramPort[])
  render?: (vertex: V) => HTMLElement | undefined
}

export interface DiagramEdgeType extends EdgeEndings {
  /** Default direction for new connections of this type. */
  directed?: boolean
  className?: string
}

/** Keys refer to vertex.type and edge.type on the existing graph objects. */
export interface DiagramSchema<V> {
  nodes?: Readonly<Record<string, DiagramNodeType<V>>>
  edges?: Readonly<Record<string, DiagramEdgeType>>
  /** Check new connections against the whole graph, including hidden vertices. */
  dag?: boolean
}

export type NodePosition = Pick<DiagramPoint, 'x' | 'y'> & Partial<Pick<DiagramPoint, 'z'>>

export interface DiagramNodeSpec<Data> {
  type?: string
  title?: string
  data?: Data
  /** Initial position in this view. */
  position?: NodePosition
}

export interface DiagramEdgeSpec {
  type?: string
  title?: string
  directed?: boolean
  ports?: EdgePorts
}

export function definition<T>(types: Readonly<Record<string, T>> | undefined, type?: string): T | undefined {
  return types && type !== undefined && Object.prototype.hasOwnProperty.call(types, type) ? types[type] : undefined
}

/** Test reachability before editing. The same guard runs for port previews. */
export function checkDag<Data>(from: IVertex<Data>, to: IVertex<Data>, directed: boolean, edges: ReadonlySet<IEdge<Data>>) {
  if (!directed) return 'A DAG requires directed connections.'
  const reachable = new Set([to])
  for (const vertex of reachable) {
    if (vertex === from) return 'This connection would create a cycle.'
    for (const edge of vertex.outgoingEdges ?? []) {
      if (edges.has(edge)) reachable.add(edge.to)
    }
  }
  return true
}

/** A supplied graph may already contain cycles. Validate it before mounting any UI. */
export function assertDag<Data>(vertices: ReadonlySet<IVertex<Data>>, edges: ReadonlySet<IEdge<Data>>) {
  const pending = new Map(Array.from(vertices, vertex => [vertex, 0]))
  for (const edge of edges) {
    if (!edge.isDirected()) throw new RangeError('A DAG requires directed connections.')
    if (!vertices.has(edge.from) || !vertices.has(edge.to)) throw new RangeError('Both endpoints must belong to this graph.')
    pending.set(edge.to, pending.get(edge.to)! + 1)
  }
  const queue = [...vertices].filter(v => !pending.get(v))
  for (const vertex of queue) {
    for (const edge of vertex.outgoingEdges ?? []) {
      if (!edges.has(edge)) continue
      const count = pending.get(edge.to)! - 1
      pending.set(edge.to, count)
      if (!count) queue.push(edge.to)
    }
  }
  if (queue.length !== vertices.size) throw new RangeError('A DAG cannot contain a cycle.')
}

export function validatePosition({ x, y, z = 0 }: NodePosition) {
  if (![x, y, z].every(Number.isFinite)) throw new RangeError('Positions must be finite')
}

/** Graph represents an undirected connection by two opposite adjacency entries. */
export function undirectedPairs<E extends IEdge<unknown>>(edges: Iterable<E>) {
  const waiting = new Map<string, E[]>()
  const pairs = new Map<E, E>()
  for (const edge of edges) {
    if (edge.isDirected()) continue
    const a = edge.from.uuid, b = edge.to.uuid
    const counterpart = waiting.get(JSON.stringify([b, a]))?.shift()
    if (counterpart) pairs.set(edge, counterpart)
    else {
      const key = JSON.stringify([a, b])
      const row = waiting.get(key) ?? []
      row.push(edge)
      waiting.set(key, row)
    }
  }
  return pairs
}
