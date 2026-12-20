import { Graph, Vertex } from '@avensio/graph'
import { undirectedPairs, validatePosition } from '../schema.js'
import type { NodeBox } from '../svg.js'
import type { DiagramFormat, DiagramImport, DiagramWriter, FileEdge, FileNode, GraphSource, ViewSource } from './format.js'

export const maxBytes = 8 * 1024 * 1024
export const maxNodes = 25_000
export const maxEdges = 50_000

export function checkSize(bytes: number) {
  if (bytes > maxBytes) throw new RangeError('Diagram input exceeds 8 MiB.')
}

function required(value: string | undefined, what: string): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`Missing ${what}.`)
  return value
}

function unique(ids: Set<string>, id: string, kind: string) {
  required(id, `${kind} ID`)
  if (ids.has(id)) throw new Error(`Duplicate ${kind} ID "${id}".`)
  ids.add(id)
}

function validateNode({ position, width, height }: FileNode) {
  if (position) validatePosition(position)
  for (const n of [width, height]) {
    if (n !== undefined && (!Number.isFinite(n) || n <= 0)) throw new Error('Invalid card dimensions.')
  }
}

function validateEdge({ weight, ports }: FileEdge) {
  if (weight !== undefined && !Number.isFinite(weight)) throw new Error('Invalid edge weight.')
  if (ports) {
    required(ports.from, 'output port ID')
    required(ports.to, 'input port ID')
  }
}

export async function readGraph(text: string, format: DiagramFormat, page: number): Promise<DiagramImport> {
  if (!format.read) throw new Error(`${format.name} does not support import.`)
  if (!Number.isSafeInteger(page) || page < 0) throw new RangeError('Invalid page index.')
  const graph = new Graph({ title: '' })
  const nodes = new Map<string, Vertex>()
  const sizes = new Map<string, Partial<NodeBox>>()
  const edgeIds = new Set<string>()
  const pending: FileEdge[] = []
  const warnings = new Set<string>()
  await format.read(text, {
    page,
    warn: message => warnings.add(message),
    setGraph({ id, title }) {
      if (id) graph.uuid = id
      if (title !== undefined) graph.title = title
    },
    node(node) {
      const { id, title, type, position, width, height } = node
      if (nodes.size >= maxNodes) throw new RangeError('Too many nodes.')
      required(id, 'node ID')
      if (nodes.has(id)) throw new Error(`Duplicate node ID "${id}".`)
      validateNode(node)
      const point = position && { x: position.x, y: position.y, z: position.z ?? 0 }
      const vertex = new Vertex({ uuid: id, title: title ?? id, type, point })
      graph.addVertex(vertex)
      nodes.set(id, vertex)
      if (width || height) sizes.set(id, { ...(width && { width }), ...(height && { height }) })
    },
    edge(edge) {
      if (pending.length >= maxEdges) throw new RangeError('Too many edges.')
      if (edge.id !== undefined) unique(edgeIds, edge.id, 'edge')
      validateEdge(edge)
      pending.push({ ...edge, ports: edge.ports && { ...edge.ports } })
    },
  })

  // Delay resolution so forward references work and generated IDs never shadow named ones.
  let serial = 0
  for (const spec of pending) {
    const from = nodes.get(spec.from), to = nodes.get(spec.to)
    if (!from || !to) throw new Error(`Unknown endpoint on edge "${spec.from}" → "${spec.to}".`)
    const edge = graph.createEdge(from, to, spec.title ?? '', spec.directed ?? true, spec.weight ?? 0)
    if (spec.id === undefined) {
      do { serial++ } while (edgeIds.has(`e${serial}`))
    }
    edge.uuid = spec.id ?? `e${serial}`
    edge.type = spec.type
    if (spec.ports) edge.data = { diagramPorts: { ...spec.ports } }
  }
  graph.isDirected()
  return { graph, format, warnings: [...warnings], layout: vertex => sizes.get(vertex.uuid!) ?? {} }
}

export function snapshot(source: GraphSource | ViewSource, warn: DiagramWriter['warn']): DiagramWriter {
  const view = 'graph' in source ? source : undefined
  const graph = 'graph' in source ? source.graph : source
  const nodeIds = new Set<string>(), edgeIds = new Set<string>()
  const nodes = [], edges = []
  for (const vertex of graph.vertices) {
    const id = required(vertex.uuid, 'node ID')
    const box = view?.getNode(id)?.box
    if (view && !box) continue
    unique(nodeIds, id, 'node')
    const point = view ? view.positionOf(vertex) : vertex.point
    const node = {
      id, title: vertex.title ?? id, type: vertex.type,
      position: point && { x: point.x, y: point.y, z: point.z ?? 0 },
      width: box?.width, height: box?.height,
    }
    validateNode(node)
    nodes.push(node)
  }
  const all = [...graph.edges]
  const reverse = undirectedPairs(all)
  for (const edge of all) {
    if (reverse.has(edge)) continue
    const from = required(edge.from.uuid, 'source ID'), to = required(edge.to.uuid, 'target ID')
    if (!nodeIds.has(from) || !nodeIds.has(to)) {
      if (view) continue
      throw new Error(`Unknown endpoint on edge "${from}" → "${to}".`)
    }
    const id = required(edge.uuid, 'edge ID')
    unique(edgeIds, id, 'edge')
    const ports = view?.edgePortsOf ? view.edgePortsOf(edge) : edge.data?.diagramPorts
    const entry = {
      id, from, to, directed: edge.isDirected(), title: edge.title ?? '', type: edge.type,
      weight: edge.weight ?? 0, ports: ports && { from: ports.from, to: ports.to },
    }
    validateEdge(entry)
    edges.push(entry)
  }
  return { id: graph.uuid ?? 'G', title: graph.title ?? '', nodes, edges, warn }
}
