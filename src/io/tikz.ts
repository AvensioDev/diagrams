import type { DiagramFormat, DiagramReader, DiagramWriter } from './format.js'
import { numberOf } from './xml.js'

const escaped: Record<string, string> = {
  '\\': '\\textbackslash{}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}', '\n': '\\\\',
}
const unescaped = new Map(Object.entries(escaped).map(([key, value]) => [value, key]))

function label(text: string) {
  return text.replace(/\r\n?/g, '\n').replace(/[\\~^{}\n&%$#_]/g, c => escaped[c] ?? '\\' + c)
}

function plain(text: string) {
  // The Java generator wraps node titles in math delimiters. Never interpret TeX.
  if (text.startsWith('$') && text.endsWith('$')) return text.slice(1, -1)
  return text.replace(/\\(?:text(?:backslash|asciitilde|asciicircum)\{\}|[\\{}&%$#_])/g, s => unescaped.get(s) ?? s[1])
}

function point(value: string) {
  const parts = value.split(',')
  // Locale-dependent String.format("%f,%f") in the Java writer.
  const numbers = parts.length === 4 ? [parts.slice(0, 2).join('.'), parts.slice(2).join('.')] : parts
  if (numbers.length !== 2) throw new Error('Expected two numeric TikZ coordinates.')
  return { x: numberOf(numbers[0])!, y: numberOf(numbers[1])! }
}

const nodeLine = /^\\node(?:\[[^\]]*\])?\s*\(([^()]+)\)\s+at\s*\(([^()]+)\)\s*\{(.*)\}\s*;$/
const edgeLine = /^\\draw(?:\[([^\]]*)\])?\s*\(([^()]+)\)\s*--\s*(?:node(?:\[[^\]]*\])?\s*\{(.*)\}\s*)?\(([^()]+)\)\s*;$/

function read(text: string, target: DiagramReader) {
  if (target.page) throw new Error('Expected a single tikzpicture.')
  const lines = text.split(/\r?\n/)
  let inside = false, complete = false
  const ids = new Map<string, string>()
  const edges = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line || line.startsWith('%')) continue
    if (/^\\begin\{tikzpicture\}(?:\[[^\]]*\])?$/.test(line)) {
      if (inside || complete) throw new Error('Expected a single tikzpicture.')
      inside = true
      continue
    }
    if (!inside) continue
    if (line === '\\end{tikzpicture}') { complete = true; inside = false; continue }
    const parts = line.split(';% id=')
    const id = parts.length === 2 ? decodeURIComponent(parts[1]) : undefined
    const command = id === undefined ? line : parts[0] + ';'
    const node = nodeLine.exec(command)
    if (node) {
      const [, name, coords, title] = node
      if (ids.has(name)) throw new Error(`Duplicate TikZ node name "${name}".`)
      ids.set(name, id ?? name)
      target.node({ id: id ?? name, title: plain(title), position: point(coords) })
      continue
    }
    const edge = edgeLine.exec(command)
    if (!edge) throw new Error(`Unsupported TikZ command on line ${i + 1}.`)
    const [, options = '', a, title = '', b] = edge
    const styles = options.split(',').map(s => s.trim())
    const reverse = styles.includes('<-')
    edges.push({ id, from: reverse ? b : a, to: reverse ? a : b, title: plain(title), directed: reverse || styles.includes('->') })
  }
  if (!complete) throw new Error('Expected a complete tikzpicture.')
  for (const edge of edges) {
    if (!ids.has(edge.from) || !ids.has(edge.to)) throw new Error('Unknown TikZ edge endpoint.')
    target.edge({ ...edge, from: ids.get(edge.from)!, to: ids.get(edge.to)! })
  }
}

function write({ nodes, edges, warn }: DiagramWriter) {
  const lines = [
    '\\documentclass{article}', '\\usepackage{tikz}', '\\begin{document}',
    '\\begin{tikzpicture}[x=0.02cm,y=-0.02cm,main/.style={draw,rounded corners,align=center}]',
  ]
  const names = new Map<string, string>()
  let nextY = 0
  for (const node of nodes) {
    const name = `n${names.size}`
    names.set(node.id, name)
    const { x, y } = node.position ?? { x: 0, y: nextY }
    nextY = y + (node.height ?? 60) + 35
    lines.push(`  \\node[main] (${name}) at (${x},${y}) {${label(node.title)}};% id=${encodeURIComponent(node.id)}`)
  }
  for (const edge of edges) {
    const text = edge.title ? `node[midway,fill=white,align=center] {${label(edge.title)}} ` : ''
    lines.push(`  \\draw${edge.directed ? '[->]' : ''} (${names.get(edge.from)}) -- ${text}(${names.get(edge.to)});% id=${encodeURIComponent(edge.id)}`)
  }
  warn('TikZ retains node and edge IDs in comments, plain labels, 2D coordinates and directions only.')
  return [...lines, '\\end{tikzpicture}', '\\end{document}'].join('\n')
}

export const tikz: DiagramFormat = {
  id: 'tikz', name: 'LaTeX / TikZ', extensions: ['tex', 'tikz'], mime: 'application/x-latex',
  matches: text => /\\begin\{tikzpicture\}/.test(text), read, write,
}
