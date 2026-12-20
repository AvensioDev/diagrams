import { parse, type ClusterStatementASTNode, type LiteralASTNode, type NodeRefASTNode } from '@ts-graphviz/ast'
import type { DiagramFormat, DiagramReader, DiagramWriter, FileEdge } from './format.js'
import { maxBytes, maxEdges } from './graph.js'
import { plainLabel } from './labels.js'
import { numberOf } from './xml.js'

type Attributes = Record<string, string>
const known = new Set(['label', 'id', 'type', 'weight', 'dir', 'pos', 'width', 'height', 'avZ',
  'tailport', 'headport', 'avSourcePort', 'avTargetPort'])

function literal(item: LiteralASTNode) {
  // The parser already decodes escaped quotes. Graphviz label escapes remain.
  if (item.quoted === 'html') return plainLabel(item.value)
  return item.value.replace(/\\([\\nlr])/g, (_, c) => c === '\\' ? '\\' : '\n')
}

function attributes(nodes: ClusterStatementASTNode[]) {
  const values: Attributes = {}
  for (const attr of nodes) {
    if (attr.type === 'Attribute' && known.has(attr.key.value)) values[attr.key.value] = literal(attr.value)
  }
  return values
}

function quote(text: string) {
  return '"' + text.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replace(/\r\n?|\n/g, '\\n') + '"'
}

/** The Java generator alone writes "strict graph" with arrow operators and dir=none. */
function normalizeJava(text: string, target: DiagramReader) {
  const lines = text.trim().split(/\r?\n/)
  if (lines[0] !== 'strict graph {' || lines[lines.length - 1] !== '}' || lines.length < 3) return text
  const body: string[] = []
  for (const line of lines.slice(1, -1)) {
    const parts = line.replace(/ \[dir=none\]$/, '').split(' -> ')
    if (!line.endsWith(' [dir=none]') || parts.length !== 2) return text
    body.push(parts.map(quote).join(' -- '))
  }
  target.warn('Normalized the Java generator’s undirected DOT syntax.')
  return `strict graph {\n${body.join('\n')}\n}`
}

function read(text: string, target: DiagramReader) {
  if (target.page) throw new Error('DOT supports one graph.')
  const ast = parse(normalizeJava(text, target), { maxInputSize: maxBytes, maxASTNodes: 250_000 })
  const graph = ast.children.find(item => item.type === 'Graph')
  if (!graph) throw new Error('Missing DOT graph.')
  const { directed: digraph, strict } = graph
  const nodes = new Map<string, Attributes>()
  const edges = new Map<string, FileEdge>()
  const meta: Attributes = {}
  let count = 0

  function visit(items: ClusterStatementASTNode[], nodeDefaults: Attributes, edgeDefaults: Attributes, root = false) {
    function node(id: string) {
      if (!nodes.has(id)) nodes.set(id, { ...nodeDefaults })
      return nodes.get(id)!
    }
    function connect(a: NodeRefASTNode, b: NodeRefASTNode, attrs: Attributes) {
      if (++count > maxEdges) throw new RangeError('Too many DOT edges.')
      const reverse = attrs.dir === 'back'
      const [tail, head] = reverse ? [b, a] : [a, b]
      const from = literal(tail.id), to = literal(head.id)
      node(from)
      node(to)
      const directed = digraph && attrs.dir !== 'none'
      const key = strict ? JSON.stringify(!digraph && from > to ? [to, from] : [from, to]) : String(count)
      const prev = edges.get(key)
      const output = tail.port ? literal(tail.port) : attrs.avSourcePort ?? attrs.tailport
      const input = head.port ? literal(head.port) : attrs.avTargetPort ?? attrs.headport
      if (!!output !== !!input) target.warn('A single endpoint port cannot form a pair and was omitted.')
      edges.set(key, {
        from: prev?.from ?? from, to: prev?.to ?? to, directed, id: attrs.id ?? prev?.id, type: attrs.type ?? prev?.type,
        title: attrs.label ?? prev?.title, weight: numberOf(attrs.weight) ?? prev?.weight,
        ports: output && input ? { from: output, to: input } : prev?.ports,
      })
    }
    for (const item of items) {
      switch (item.type) {
        case 'Attribute':
          if (root) Object.assign(meta, attributes([item]))
          break
        case 'AttributeList':
          if (item.kind === 'Node') Object.assign(nodeDefaults, attributes(item.children))
          else if (item.kind === 'Edge') Object.assign(edgeDefaults, attributes(item.children))
          else if (root) Object.assign(meta, attributes(item.children))
          break
        case 'Subgraph':
          target.warn('DOT subgraphs were flattened.')
          visit(item.children, { ...nodeDefaults }, { ...edgeDefaults })
          break
        case 'Node':
          Object.assign(node(literal(item.id)), attributes(item.children))
          break
        case 'Edge': {
          const attrs = { ...edgeDefaults, ...attributes(item.children) }
          const sets = item.targets.map(t => t.type === 'NodeRef' ? [t] : t.children)
          if (attrs.id && (sets.length > 2 || sets.some(s => s.length > 1))) {
            target.warn('Expanded DOT edge groups received individual edge IDs.')
            delete attrs.id
          }
          for (let i = 1; i < sets.length; ++i) {
            for (const a of sets[i - 1]) for (const b of sets[i]) connect(a, b, attrs)
          }
          break
        }
      }
    }
  }
  visit(graph.children, {}, {}, true)
  target.setGraph({ id: graph.id ? literal(graph.id) : undefined, title: meta.label })
  for (const [id, attrs] of nodes) {
    let position
    if (attrs.pos) {
      const [x, y, z] = attrs.pos.replace(/!$/, '').split(',').map(numberOf)
      if (x === undefined || y === undefined) throw new Error('Invalid DOT position.')
      position = { x, y: y === 0 ? 0 : -y, z: z ?? numberOf(attrs.avZ) ?? 0 }
    }
    const width = numberOf(attrs.width), height = numberOf(attrs.height)
    target.node({ id, title: attrs.label === '\\N' ? id : attrs.label, type: attrs.type,
      position, width: width && width * 96, height: height && height * 96 })
  }
  for (const edge of edges.values()) target.edge(edge)
}

function list(attrs: Record<string, string | number | undefined>) {
  return '[' + Object.entries(attrs).filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}=${quote(String(value))}`).join(', ') + ']'
}

function write({ id, title, nodes, edges }: DiagramWriter) {
  const directed = edges.some(e => e.directed)
  const lines = [`${directed ? 'digraph' : 'graph'} ${quote(id)} {`, `  graph ${list({ label: title })};`]
  for (const node of nodes) {
    const p = node.position
    const attrs = list({ label: node.title, type: node.type, pos: p && `${p.x},${-p.y}!`, avZ: p?.z,
      width: node.width && node.width / 96, height: node.height && node.height / 96 })
    lines.push(`  ${quote(node.id)} ${attrs};`)
  }
  for (const edge of edges) {
    const attrs = list({ id: edge.id, label: edge.title, type: edge.type, weight: edge.weight,
      dir: directed && !edge.directed ? 'none' : undefined, avSourcePort: edge.ports?.from, avTargetPort: edge.ports?.to })
    lines.push(`  ${quote(edge.from)} ${directed ? '->' : '--'} ${quote(edge.to)} ${attrs};`)
  }
  return [...lines, '}'].join('\n')
}

export const dot: DiagramFormat = {
  id: 'dot', name: 'Graphviz DOT', mime: 'text/vnd.graphviz', extensions: ['dot', 'gv'],
  matches: text => /^\s*(?:strict\s+)?(?:di)?graph\b/im.test(text), read, write,
}
