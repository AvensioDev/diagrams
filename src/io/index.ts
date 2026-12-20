import { graphML, yWorksGraphML } from './graphml.js'
import { drawio } from './drawio.js'
import { dot } from './dot.js'
import { plantUmlMindmap } from './plantuml.js'
import { tikz } from './tikz.js'
import { checkSize, readGraph, snapshot } from './graph.js'
import type { DiagramExport, DiagramFormat, GraphSource, ReadOptions, ViewSource } from './format.js'

export type * from './format.js'
export { graphML, yWorksGraphML, drawio, dot, plantUmlMindmap, tikz }

/** The two GraphML variants share a reader. Prefer the specific signature. */
export const diagramFormats: readonly DiagramFormat[] = Object.freeze([
  yWorksGraphML, graphML, drawio, dot, plantUmlMindmap, tikz,
])

/** Local format selection and file interchange. No registration on Graph or global state. */
export class DiagramIO {
  private readonly registry = new Map<string, DiagramFormat>()

  constructor(formats: readonly DiagramFormat[] = diagramFormats) {
    for (const format of formats) this.register(format)
  }

  get formats() {
    return [...this.registry.values()]
  }

  register(format: DiagramFormat) {
    if (!format.id || !format.extensions.length || (!format.read && !format.write)) throw new Error('Invalid diagram format.')
    if (this.registry.has(format.id)) throw new Error(`Duplicate diagram format "${format.id}".`)
    this.registry.set(format.id, format)
    return this
  }

  private format(id: string) {
    const format = this.registry.get(id)
    if (!format) throw new Error(`Unknown diagram format "${id}".`)
    return format
  }

  /** Content takes precedence over filename and MIME. Ambiguous hints need an explicit ID. */
  detect(text: string, { fileName, mime }: Pick<ReadOptions, 'fileName' | 'mime'> = {}): DiagramFormat | undefined {
    const readers = this.formats.filter(f => f.read)
    const matched = readers.find(f => f.matches?.(text))
    if (matched) return matched
    const byName = readers.filter(f => f.extensions.some(ext => fileName?.toLowerCase().endsWith(`.${ext}`)))
    if (byName.length === 1) return byName[0]
    const byMime = readers.filter(f => f.mime === mime?.split(';')[0].trim().toLowerCase())
    if (byMime.length === 1) return byMime[0]
  }

  async read(text: string, options: ReadOptions = {}) {
    checkSize(text.length)
    checkSize(new TextEncoder().encode(text).length)
    const input = text.replace(/^\uFEFF/, '')
    if (!input.trim()) throw new Error('Empty diagram input.')
    const format = options.format !== undefined ? this.format(options.format) : this.detect(input, options)
    if (!format) throw new Error('Unrecognized diagram. Choose an import format.')
    return readGraph(input, format, options.page ?? 0)
  }

  async readFile(file: Blob & { name?: string }, options: ReadOptions = {}) {
    checkSize(file.size)
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
    return this.read(text, { fileName: file.name, mime: file.type, ...options })
  }

  async write(source: GraphSource | ViewSource, formatId: string): Promise<DiagramExport> {
    const format = this.format(formatId)
    if (!format.write) throw new Error(`${format.name} does not support export.`)
    const warnings = new Set<string>()
    const text = await format.write(snapshot(source, message => warnings.add(message)))
    return { text, format, warnings: [...warnings] }
  }
}

/** Download a completed export in a browser. File I/O is optional. */
export function downloadDiagram(file: DiagramExport, fileName = `diagram.${file.format.extensions[0]}`) {
  const link = document.createElement('a')
  link.download = fileName
  link.href = URL.createObjectURL(new Blob([file.text], { type: `${file.format.mime};charset=utf-8` }))
  try { link.click() } finally { setTimeout(() => URL.revokeObjectURL(link.href), 0) }
}
