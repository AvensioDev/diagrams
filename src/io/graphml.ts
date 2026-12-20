import type { DiagramFormat, DiagramReader, DiagramWriter } from './format.js'
import { child, escapeXml, find, numberOf, pageOf, parseXml, positionOf, tag, xmlHeader, xmlRoot, type Xml } from './xml.js'

const graphmlNS = 'http://graphml.graphdrawing.org/xmlns'
const yNS = 'http://www.yworks.com/xml/graphml'
const fields = {
  label: 'string', type: 'string', x: 'double', y: 'double', z: 'double',
  width: 'double', height: 'double', weight: 'double',
  sourceport: 'string', targetport: 'string', 'avensio.id': 'string',
}

function dataReader(root: Xml, target: DiagramReader) {
  const keys = new Map<string, string>()
  const defaults = new Map<string, Record<string, string>>()
  const known = (field: string) => Object.hasOwn(fields, field) || field === 'name' || field === 'title'
  for (const key of root.children.filter(el => el.name === 'key')) {
    const { id, 'attr.name': name, for: scope = 'all' } = key.attrs
    if (!id || keys.has(id)) throw new Error('Missing or duplicate GraphML key ID.')
    const field = (name ?? id).toLowerCase()
    keys.set(id, field)
    const value = child(key, 'default')?.text
    if (value !== undefined && known(field)) {
      const row = defaults.get(scope) ?? {}
      row[field] = value
      defaults.set(scope, row)
    }
  }
  return (item: Xml) => {
    const data: Record<string, string> = { ...defaults.get('all'), ...defaults.get(item.name) }
    for (const entry of item.children.filter(el => el.name === 'data')) {
      if (entry.children.length) continue
      const field = keys.get(entry.attrs.key) ?? entry.attrs.key
      if (known(field)) data[field] = entry.text
      else if (entry.text.trim()) target.warn('Additional GraphML attributes were omitted.')
    }
    return data
  }
}

function read(text: string, target: DiagramReader) {
  const root = parseXml(text)
  if (root.name !== 'graphml') throw new Error('Expected a GraphML document.')
  const graph = pageOf(root.children.filter(el => el.name === 'graph'), target)
  const { edgedefault } = graph.attrs
  if (edgedefault !== 'directed' && edgedefault !== 'undirected') throw new Error('Invalid GraphML edgedefault.')
  if (graph.children.some(el => find(el, 'graph') || el.name === 'hyperedge' || el.name === 'locator')) {
    throw new Error('Nested, external and hyperedge GraphML graphs are unsupported.')
  }
  const data = dataReader(root, target)
  const meta = data(graph)
  target.setGraph({ id: meta['avensio.id'] ?? graph.attrs.id, title: meta.label ?? meta.title ?? meta.name })
  const ids = new Map<string, string>()
  for (const node of graph.children.filter(el => el.name === 'node')) {
    const d = data(node)
    const geometry = find(node, 'Geometry')?.attrs
    const id = d['avensio.id'] ?? node.attrs.id
    if (!node.attrs.id || ids.has(node.attrs.id)) throw new Error('Missing or duplicate node ID in GraphML.')
    ids.set(node.attrs.id, id)
    target.node({
      id, title: find(node, 'NodeLabel')?.text ?? d.label ?? d.title ?? d.name, type: d.type,
      position: positionOf({ x: geometry?.x ?? d.x, y: geometry?.y ?? d.y, z: d.z }),
      width: numberOf(geometry?.width ?? d.width) || undefined, height: numberOf(geometry?.height ?? d.height) || undefined,
    })
  }
  for (const edge of graph.children.filter(el => el.name === 'edge')) {
    const d = data(edge)
    const { source, target: dest, directed = String(edgedefault === 'directed') } = edge.attrs
    if (!['true', 'false', '1', '0'].includes(directed)) throw new Error('Invalid GraphML edge direction.')
    const from = edge.attrs.sourceport ?? d.sourceport, to = edge.attrs.targetport ?? d.targetport
    if (!!from !== !!to) target.warn('A single endpoint port cannot form a pair and was omitted.')
    if (!ids.has(source) || !ids.has(dest)) throw new Error(`Unknown GraphML endpoint "${source}" → "${dest}".`)
    target.edge({
      id: d['avensio.id'] ?? edge.attrs.id, from: ids.get(source)!, to: ids.get(dest)!,
      title: find(edge, 'EdgeLabel')?.text ?? d.label ?? d.title ?? d.name, type: d.type, weight: numberOf(d.weight),
      directed: directed === 'true' || directed === '1', ports: from && to ? { from, to } : undefined,
    })
  }
}

function values(data: Partial<Record<keyof typeof fields, string | number>>) {
  return Object.entries(data).map(([key, value]) => value === undefined ? '' : tag('data', { key }, escapeXml(String(value)))).join('')
}

// GraphML IDs are XML NMTOKENs. Keep arbitrary application IDs in a declared data key.
function tokenIds(ids: string[]) {
  const taken = new Set(ids)
  let serial = 0
  return (id: string) => {
    if (/^[A-Za-z0-9_.:-]+$/.test(id)) return { id, data: '' }
    let token: string
    do { token = `id${++serial}` } while (taken.has(token))
    return { id: token, data: values({ 'avensio.id': id }) }
  }
}

function write({ id, title, nodes, edges }: DiagramWriter, yWorks: boolean) {
  const keys = Object.entries(fields).map(([key, type]) =>
    tag('key', { id: key, for: 'all', 'attr.name': key, 'attr.type': type }))
  if (yWorks) for (const kind of ['node', 'edge']) {
    keys.push(tag('key', { id: kind, for: kind, 'yfiles.type': kind + 'graphics' }))
  }
  const token = tokenIds([id, ...nodes.map(node => node.id), ...edges.map(edge => edge.id)])
  const graphId = token(id)
  const body = [graphId.data + values({ label: title })]
  const ids = new Map<string, string>()
  let nextY = 0
  for (const node of nodes) {
    const key = token(node.id)
    ids.set(node.id, key.id)
    const { width, height, position, type } = node
    let content = key.data + values({ label: node.title, type, width, height, ...position })
    if (yWorks) {
      const geometry = { x: position?.x ?? 0, y: position?.y ?? nextY, width: width ?? 160, height: height ?? 60 }
      nextY = geometry.y + geometry.height + 35
      content += tag('data', { key: 'node' }, tag('y:ShapeNode', {},
        tag('y:Geometry', geometry) + tag('y:Fill', { color: '#EDF6FA', transparent: false })
        + tag('y:BorderStyle', { color: '#38566B', type: 'line', width: 1 })
        + tag('y:NodeLabel', {}, escapeXml(node.title))
        + tag('y:Shape', { type: 'roundrectangle' })))
    }
    body.push(tag('node', { id: key.id }, content))
  }
  for (const edge of edges) {
    const key = token(edge.id)
    let content = key.data + values({ label: edge.title, type: edge.type, weight: edge.weight,
      sourceport: edge.ports?.from, targetport: edge.ports?.to })
    if (yWorks) {
      content += tag('data', { key: 'edge' }, tag('y:PolyLineEdge', {},
        tag('y:LineStyle', { color: '#38566B', type: 'line', width: 1 })
        + tag('y:Arrows', { source: 'none', target: edge.directed ? 'standard' : 'none' })
        + tag('y:EdgeLabel', {}, escapeXml(edge.title))
        + tag('y:BendStyle', { smoothed: false })))
    }
    body.push(tag('edge', { id: key.id, source: ids.get(edge.from), target: ids.get(edge.to), directed: edge.directed }, content))
  }
  const graph = tag('graph', { id: graphId.id, edgedefault: edges.some(e => e.directed) ? 'directed' : 'undirected' }, body.join('\n'))
  return xmlHeader + tag('graphml', { xmlns: graphmlNS, 'xmlns:y': yWorks ? yNS : undefined }, keys.join('\n') + '\n' + graph)
}

const matches = (text: string) => xmlRoot(text) === 'graphml'

export const graphML: DiagramFormat = {
  id: 'graphml', name: 'GraphML', extensions: ['graphml', 'xml'], mime: 'application/x-graphml+xml',
  matches, read, write: source => write(source, false),
}

export const yWorksGraphML: DiagramFormat = {
  ...graphML, id: 'yworks', name: 'yEd GraphML', extensions: ['graphml'],
  matches: text => matches(text) && (text.includes(yNS) || text.includes('yfiles.type=')),
  write: source => write(source, true),
}
