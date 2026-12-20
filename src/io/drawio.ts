import type { DiagramFormat, DiagramReader, DiagramWriter } from './format.js'
import { checkSize } from './graph.js'
import { plainLabel } from './labels.js'
import { child, numberOf, pageOf, parseXml, tag, xmlHeader, xmlRoot, type Xml } from './xml.js'

/** mxfile pages contain either a model or Base64(raw DEFLATE(encodeURIComponent(xml))). */
async function unpack(text: string) {
  const data = text.trim()
  if (data.startsWith('<')) return data
  if (!data) throw new Error('Empty draw.io page.')
  if (typeof DecompressionStream === 'undefined') throw new Error('This runtime needs DecompressionStream for compressed draw.io pages.')
  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0))
  const stream = new ReadableStream<BufferSource>({ start(controller) { controller.enqueue(bytes); controller.close() } })
  const reader = stream.pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  let size = 0, xml = ''
  const decoder = new TextDecoder('utf-8', { fatal: true })
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.byteLength
      checkSize(size)
      xml += decoder.decode(value, { stream: true })
    }
    return decodeURIComponent(xml + decoder.decode())
  } finally { await reader.cancel() }
}

function cellOf(el: Xml) {
  const cell = el.name === 'mxCell' ? el : child(el, 'mxCell')
  if (!cell) return
  const attrs = { ...cell.attrs, ...el.attrs }
  const style = new Map((attrs.style ?? '').split(';').map(part => {
    const [key, value] = part.split('=')
    return [key, value] as const
  }))
  const value = attrs.label ?? attrs.value ?? ''
  const title = style.get('html') === '1' ? plainLabel(value) : value
  const geometry = child(cell, 'mxGeometry')
  return {
    attrs, style, title, id: attrs.avId ?? attrs.id, geometry,
    width: numberOf(geometry?.attrs.width) || undefined, height: numberOf(geometry?.attrs.height) || undefined,
  }
}

type Cell = NonNullable<ReturnType<typeof cellOf>>

function coordinates(cell: Cell, cells: Map<string, Cell>, depth = 0): { x: number, y: number } {
  if (depth >= 128) throw new Error('Cyclic or overly deep draw.io group.')
  const g = cell.geometry
  const offset = g?.children.find(c => c.name === 'mxPoint' && c.attrs.as === 'offset')?.attrs
  const parent = cells.get(cell.attrs.parent)
  const origin = parent ? coordinates(parent, cells, depth + 1) : { x: 0, y: 0 }
  const relative = g?.attrs.relative === '1'
  return {
    x: origin.x + (numberOf(g?.attrs.x) ?? 0) * (relative ? parent?.width ?? 1 : 1) + (relative ? numberOf(offset?.x) ?? 0 : 0),
    y: origin.y + (numberOf(g?.attrs.y) ?? 0) * (relative ? parent?.height ?? 1 : 1) + (relative ? numberOf(offset?.y) ?? 0 : 0),
  }
}

async function read(text: string, target: DiagramReader) {
  const doc = parseXml(text)
  const page = pageOf(doc.name === 'mxfile' ? doc.children.filter(c => c.name === 'diagram') : [doc], target)
  let model = page
  if (page.name === 'diagram') {
    target.setGraph({ id: page.attrs.id, title: page.attrs.name })
    model = child(page, 'mxGraphModel') ?? parseXml(await unpack(page.text))
  }
  const root = child(model, 'root')
  if (model.name !== 'mxGraphModel' || !root) throw new Error('Expected a draw.io mxGraphModel with a root.')
  const cells = new Map<string, Cell>()
  for (const element of root.children) {
    const cell = cellOf(element)
    if (!cell) { target.warn('Unrecognized draw.io objects were omitted.'); continue }
    if (!cell.attrs.id || cells.has(cell.attrs.id)) throw new Error('Missing or duplicate draw.io cell ID.')
    cells.set(cell.attrs.id, cell)
  }
  for (const cell of cells.values()) {
    const { attrs, title, id, width, height } = cell
    if (attrs.vertex !== '1') continue
    const parent = cells.get(attrs.parent)
    if (parent?.attrs.edge === '1') {
      parent.title = [parent.title, title].filter(Boolean).join('\n')
      continue
    }
    if (parent?.attrs.vertex === '1') target.warn('Groups were flattened to absolute card positions.')
    const position = cell.geometry ? { ...coordinates(cell, cells), z: numberOf(attrs.avZ) ?? 0 } : undefined
    target.node({ id, title, position, width, height, type: attrs.avType })
  }
  for (const { attrs, style, title, id } of cells.values()) {
    if (attrs.edge !== '1') continue
    const source = cells.get(attrs.source), dest = cells.get(attrs.target)
    if (!source || !dest) throw new Error(`Unknown or missing endpoint on draw.io edge "${id}".`)
    const start = (style.get('startArrow') ?? 'none') !== 'none'
    const end = style.get('endArrow') !== 'none'
    if (start && end) target.warn('Double-headed draw.io arrows were imported as undirected edges.')
    const reverse = start && !end
    const ports = attrs.avSourcePort && attrs.avTargetPort
      ? { from: attrs.avSourcePort, to: attrs.avTargetPort } : undefined
    target.edge({
      id, title, from: reverse ? dest.id : source.id, to: reverse ? source.id : dest.id, directed: start !== end,
      weight: numberOf(attrs.avWeight), type: attrs.avType,
      ports: reverse && ports ? { from: ports.to, to: ports.from } : ports,
    })
  }
}

function write(source: DiagramWriter) {
  const cells = [tag('mxCell', { id: '0' }), tag('mxCell', { id: '1', parent: '0' })]
  const ids = new Map<string, string>()
  const used = new Set(['0', '1'])
  let serial = 0
  function cellId(id: string) {
    let candidate = id
    while (used.has(candidate)) candidate = `cell-${++serial}`
    used.add(candidate)
    return candidate
  }
  // draw.io's object wrapper keeps custom properties editable in its data dialog.
  function cell(id: string, original: string, label: string, attrs: Record<string, string | number | undefined>,
    geometry: string, metadata: Record<string, string | number | undefined>) {
    const data = { avId: original === id ? undefined : original, ...metadata }
    const custom = Object.values(data).some(v => v !== undefined)
    const element = tag('mxCell', { id: custom ? undefined : id, value: custom ? undefined : label, parent: '1', ...attrs }, geometry)
    cells.push(custom ? tag('object', { id, label, ...data }, element) : element)
  }
  let nextY = 0
  for (const node of source.nodes) {
    const id = cellId(node.id)
    ids.set(node.id, id)
    const { x, y, z } = node.position ?? { x: 0, y: nextY }
    const height = node.height ?? 60
    nextY = y + height + 35
    cell(id, node.id, node.title, { vertex: 1, style: 'rounded=1;whiteSpace=wrap;html=0;' },
      tag('mxGeometry', { x, y, width: node.width ?? 160, height, as: 'geometry' }), { avType: node.type, avZ: z || undefined })
  }
  for (const edge of source.edges) {
    cell(cellId(edge.id), edge.id, edge.title, {
      edge: 1, source: ids.get(edge.from), target: ids.get(edge.to),
      style: `edgeStyle=orthogonalEdgeStyle;rounded=1;html=0;endArrow=${edge.directed ? 'classic' : 'none'};`,
    }, tag('mxGeometry', { relative: 1, as: 'geometry' }), {
      avType: edge.type, avWeight: edge.weight || undefined, avSourcePort: edge.ports?.from, avTargetPort: edge.ports?.to,
    })
  }
  const model = tag('mxGraphModel', {}, tag('root', {}, cells.join('\n')))
  return xmlHeader + tag('mxfile', { compressed: false }, tag('diagram', { id: source.id, name: source.title || 'Page-1' }, model))
}

export const drawio: DiagramFormat = {
  id: 'drawio', name: 'draw.io', extensions: ['drawio', 'xml'], mime: 'application/vnd.jgraph.mxfile',
  matches: text => ['mxfile', 'mxGraphModel', 'diagram'].includes(xmlRoot(text) ?? ''), read, write,
}
