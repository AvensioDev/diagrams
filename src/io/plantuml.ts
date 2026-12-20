import type { DiagramFormat, DiagramReader, DiagramWriter } from './format.js'

function read(text: string, target: DiagramReader) {
  if (target.page) throw new Error('Expected a single mind map.')
  const lines = text.trim().split(/\r?\n/)
  if (!/^@startmindmap(?:\s+.*)?$/.test(lines[0]) || lines.pop()?.trim() !== '@endmindmap') {
    throw new Error('Expected @startmindmap and @endmindmap.')
  }
  const parents: string[] = []
  let serial = 0
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line || line.startsWith("'")) continue
    if (/^(?:left|right) side$/i.test(line)) {
      target.warn('Mind map branch styling and side hints were omitted.')
      parents.length = Math.min(1, parents.length)
      continue
    }
    const match = /^(\*+|\++|-+|#+)(\[[^\]]+\])?(_?)\s+(.+)$/.exec(line)
    if (!match) throw new Error(`Unsupported mind map syntax on line ${i + 1}.`)
    const depth = match[1].length
    if (depth > parents.length + 1 || (depth === 1 && serial)) {
      throw new Error(`Expected one root and consecutive mind map levels on line ${i + 1}.`)
    }
    if (match[2] || match[3] || match[1].startsWith('-')) target.warn('Mind map branch styling and side hints were omitted.')
    const id = `n${++serial}`
    const title = match[4].replace(/\\n|<U\+([a-fA-F0-9]{4,6})>/g, (_, hex) =>
      hex ? String.fromCodePoint(parseInt(hex, 16)) : '\n')
    target.node({ id, title })
    if (depth > 1) target.edge({ from: parents[depth - 2], to: id })
    parents.length = depth
    parents[depth - 1] = id
  }
  if (!serial) throw new Error('Missing mind map root.')
}

function label(title: string) {
  if (!title.trim()) throw new Error('Mind map nodes need a non-empty title.')
  // Keep each topic on exactly one line, including titles containing directives or markup.
  return title.replace(/\r\n?|\n|[\\<>[\]%$!@]|([*_/".~-])(?=\1)|^\s|\s$/gu, c => c.startsWith('\r') || c === '\n'
    ? '\\n' : `<U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}>`)
}

function write({ nodes, edges, warn }: DiagramWriter) {
  const treeError = 'A PlantUML mind map requires one directed tree with a single root.'
  const children = new Map(nodes.map(node => [node.id, [] as string[]]))
  const titles = new Map(nodes.map(node => [node.id, node.title]))
  const roots = new Set(children.keys())
  for (const edge of edges) {
    if (!edge.directed || !roots.delete(edge.to)) throw new Error(treeError)
    children.get(edge.from)!.push(edge.to)
  }
  if (roots.size !== 1) throw new Error(treeError)
  const stack = [{ id: [...roots][0], depth: 1 }]
  const lines = ['@startmindmap']
  while (stack.length) {
    const { id, depth } = stack.pop()!
    if (depth > 512) throw new RangeError('Mind map exceeds 512 levels.')
    lines.push(`${'*'.repeat(depth)} ${label(titles.get(id)!)}`)
    for (const child of children.get(id)!.reverse()) stack.push({ id: child, depth: depth + 1 })
  }
  if (lines.length !== nodes.length + 1) throw new Error(treeError)
  warn('PlantUML mind maps retain topic titles and parentage only. IDs are regenerated on import.')
  return [...lines, '@endmindmap'].join('\n')
}

export const plantUmlMindmap: DiagramFormat = {
  id: 'plantuml', name: 'PlantUML mind map', extensions: ['puml', 'plantuml'], mime: 'application/plantuml-mindmap',
  matches: text => /^\s*@startmindmap\b/.test(text), read, write,
}
