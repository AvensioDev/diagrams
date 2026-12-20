import { SaxesParser } from 'saxes'
import type { DiagramReader } from './format.js'

export interface Xml {
  name: string
  attrs: Record<string, string>
  text: string
  children: Xml[]
}

/** Inspect the document element only. A DOT label or an XML comment may contain "<graphml>". */
export function xmlRoot(text: string) {
  if (!text.trimStart().startsWith('<')) return
  let start = text.indexOf('<')
  while (start >= 0) {
    const end = text.startsWith('<!--', start) ? '-->' : text.startsWith('<?', start) ? '?>' : undefined
    if (!end) return /^<(?:!DOCTYPE\s+)?(?:[\w.-]+:)?([\w.-]+)(?=[\s/>])/.exec(text.slice(start))?.[1]
    const next = text.indexOf(end, start + 2)
    if (next === -1) return
    start = text.indexOf('<', next + end.length)
  }
}

/** A local element tree with namespace-aware syntax checks, no external lookups or DTDs. */
export function parseXml(text: string): Xml {
  const parser = new SaxesParser({ xmlns: true })
  const stack: Xml[] = []
  let root: Xml | undefined, count = 0
  parser.on('doctype', () => { throw new Error('XML document types and entities are not supported.') })
  parser.on('opentag', tag => {
    if (stack.length >= 128 || ++count > 200_000) throw new RangeError('XML structure exceeds diagram limits.')
    const attrs = Object.create(null)
    for (const attr of Object.values(tag.attributes)) attrs[attr.name] = attr.value
    const node: Xml = { name: tag.local, text: '', attrs, children: [] }
    if (stack.length) stack[stack.length - 1].children.push(node)
    else root = node
    stack.push(node)
  })
  const append = (value: string) => {
    if (stack.length) stack[stack.length - 1].text += value
  }
  parser.on('text', append)
  parser.on('cdata', append)
  parser.on('closetag', () => { stack.pop() })
  parser.write(text).close()
  if (!root) throw new Error('Missing XML root element.')
  return root
}

export function child(el: Xml, name: string) {
  return el.children.find(c => c.name === name)
}

export function find(el: Xml, name: string): Xml | undefined {
  if (el.name === name) return el
  for (const c of el.children) {
    const found = find(c, name)
    if (found) return found
  }
}

export function pageOf(pages: Xml[], reader: DiagramReader) {
  const page = pages[reader.page]
  if (!page) throw new Error(`No page ${reader.page + 1} in this document.`)
  if (pages.length > 1) reader.warn(`Imported page ${reader.page + 1} of ${pages.length}.`)
  return page
}

export function numberOf(value?: string) {
  if (value === undefined) return
  const n = Number(value)
  if (!value.trim() || !Number.isFinite(n)) throw new Error(`Invalid number "${value}".`)
  return n
}

export function positionOf({ x, y, z }: Record<string, string | undefined>) {
  if (x === undefined && y === undefined && z === undefined) return
  return { x: numberOf(x) ?? 0, y: numberOf(y) ?? 0, z: numberOf(z) ?? 0 }
}

export const xmlHeader = '<?xml version="1.0" encoding="UTF-8"?>\n'

export function escapeXml(value: string) {
  if (/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/u.test(value)) {
    throw new Error('Invalid character in XML text.')
  }
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;')
    .replaceAll('\r', '&#13;').replaceAll('\n', '&#10;').replaceAll('\t', '&#9;')
}

/** Element and attribute names are constants in the bundled writers. Escape every data value. */
export function tag(name: string, attrs: Record<string, string | number | boolean | undefined>, content?: string) {
  let open = '<' + name
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== undefined) open += ` ${key}="${escapeXml(String(value))}"`
  }
  return content === undefined ? open + '/>' : `${open}>${content}</${name}>`
}
