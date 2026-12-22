import { SaxesParser, type SaxesTagNS } from 'saxes'
import type { GraphReader } from '@avensio/graph/io'
import type { DiagramGroup, DiagramPort, EdgeEnding, EdgeEndings, NodeStatus } from '../index.js'
import type { DiagramFormat, DiagramPresentation } from './index.js'

const namespace = 'http://www.w3.org/2000/svg'

function matches(text: string) {
  let pos = text.indexOf('<')
  if (pos < 0 || text.slice(0, pos).trim()) return false
  while (text.startsWith('<?', pos) || text.startsWith('<!--', pos)) {
    const end = text.startsWith('<?', pos) ? '?>' : '-->'
    const next = text.indexOf(end, pos + 2)
    if (next < 0) return false
    pos = text.indexOf('<', next + end.length)
    if (pos < 0) return false
  }
  return /^<(?:!DOCTYPE\s+)?(?:[\w.-]+:)?svg(?=[\s/>])/.test(text.slice(pos))
}

function attribute(tag: SaxesTagNS, name: string) {
  return tag.attributes[name]?.value
}

function required(tag: SaxesTagNS, name: string) {
  const value = attribute(tag, name)
  if (!value?.trim()) throw new Error(`Missing SVG ${name}.`)
  return value
}

function number(value: string) {
  const parsed = Number(value)
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim()) || !Number.isFinite(parsed)) {
    throw new Error('Invalid SVG number.')
  }
  return parsed
}

function index(value: string) {
  const parsed = number(value)
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error('Invalid SVG index.')
  return parsed
}

function ending(value: string): EdgeEnding {
  if (value === 'none' || value === 'arrow' || value === 'triangle' || value === 'diamond' || value === 'circle') return value
  throw new Error('Invalid SVG edge marker.')
}

function readCanvas(tag: SaxesTagNS, target: GraphReader) {
  if (tag.local !== 'svg' || tag.uri !== namespace || !attribute(tag, 'data-av-diagram')) {
    throw new Error('Open an editable SVG exported by @avensio/diagrams. This image has no diagram information.')
  }
  if (attribute(tag, 'data-av-diagram') !== '1') throw new Error('Unsupported diagram SVG version.')
  target.setGraph({ id: required(tag, 'data-graph-id'), title: attribute(tag, 'data-graph-title') ?? '' })
  const box = attribute(tag, 'viewBox')
  if (attribute(tag, 'data-orbit') !== undefined) {
    target.warn('The SVG shows the 3D projection. Editing resumes in the original 2D layout.')
  } else if (box !== undefined) {
    const values = box.trim().split(/[\s,]+/).map(number)
    const [minX, minY, width, height] = values
    if (values.length !== 4 || width <= 0 || height <= 0) throw new Error('Invalid SVG viewBox.')
    return { minX, minY, width, height }
  }
}

function readEdge(tag: SaxesTagNS, target: GraphReader) {
  const directed = required(tag, 'data-directed')
  if (directed !== 'true' && directed !== 'false') throw new Error('Invalid SVG edge direction.')
  const from = attribute(tag, 'data-from-port'), to = attribute(tag, 'data-to-port')
  if ((from === undefined) !== (to === undefined)) throw new Error('Incomplete SVG port pair.')
  const id = required(tag, 'data-edge')
  target.edge({
    id, from: required(tag, 'data-from'), to: required(tag, 'data-to'),
    directed: directed === 'true', weight: number(required(tag, 'data-weight')),
    title: attribute(tag, 'data-title') ?? '', type: attribute(tag, 'data-edge-type') || undefined,
    ports: from !== undefined && to !== undefined ? { from, to } : undefined,
  })
  return id
}

function readPort(tag: SaxesTagNS) {
  const direction = required(tag, 'data-direction')
  if (direction !== 'input' && direction !== 'output') throw new Error('Invalid SVG port direction.')
  const port: DiagramPort = { id: required(tag, 'data-port'), direction }
  const label = attribute(tag, 'data-label'), type = attribute(tag, 'data-type')
  if (label !== undefined) port.label = label
  if (type) port.type = type
  return port
}

/**
 * Read only the renderer's own layers. Never mount file markup, evaluate CSS
 * or follow links. Coordinates come from the actual SVG card rectangles.
 */
function readSvg(text: string, target: GraphReader): DiagramPresentation {
  if (target.page !== 0) throw new RangeError('An SVG has only one page.')
  const parser = new SaxesParser({ xmlns: true })
  const presentation: DiagramPresentation = {}
  const layers = new Map<string, number>()
  const groups = new Map<string, DiagramGroup>()
  const membership = new Map<string, string>()
  const status = new Map<string, NodeStatus>()
  const endings = new Map<string, EdgeEndings>()
  const nodes = new Set<string>()
  const ports = new Map<string, DiagramPort[]>()
  const pins = new Map<string, { ids: Set<string>, ordered: Map<number, DiagramPort> }>()
  const sections = new Set<string>()
  let depth = 0, count = 0
  let section: string | undefined
  let node: SaxesTagNS | undefined
  let hasBox = false
  parser.on('doctype', () => { throw new Error('SVG document types and entities are not supported.') })
  parser.on('opentag', tag => {
    if (++depth > 128 || ++count > 200_000) throw new RangeError('SVG structure exceeds graph limits.')
    const attr = (name: string) => attribute(tag, name)
    const get = (name: string) => required(tag, name)
    if (depth === 1) {
      const box = readCanvas(tag, target)
      if (box) presentation.initialViewBox = box
      return
    }
    if (tag.uri !== namespace || depth > 4) return
    const classes = attr('class')?.split(/\s+/) ?? []
    if (depth === 2 && tag.local === 'g') {
      section = classes.find(c => ['av-nodes', 'av-edges', 'av-ports', 'av-groups'].includes(c))
      if (!section) return
      if (sections.has(section)) throw new Error(`Duplicate SVG layer "${section}".`)
      sections.add(section)
      if (section === 'av-edges' && attr('data-direction') !== undefined) {
        const direction = get('data-direction')
        if (direction !== 'up' && direction !== 'down' && direction !== 'left' && direction !== 'right') {
          throw new Error('Invalid SVG layer direction.')
        }
        presentation.initialRouting = { direction, gap: number(get('data-gap')), layers }
      }
    } else if (depth === 3 && tag.local === 'g') {
      if (section === 'av-nodes') {
        if (!classes.includes('av-node')) throw new Error('Invalid SVG node group.')
        node = tag
        hasBox = false
        const id = get('data-vertex')
        nodes.add(id)
        const layer = attr('data-layer'), label = attr('data-status')
        if (layer !== undefined) layers.set(id, index(layer))
        if (attr('data-node-group') !== undefined) membership.set(id, get('data-node-group'))
        if (label !== undefined) status.set(id, { label })
      } else if (section === 'av-edges') {
        const id = readEdge(tag, target)
        endings.set(id, { start: ending(get('data-start')), end: ending(get('data-end')) })
      } else if (section === 'av-groups') {
        const id = get('data-group')
        if (groups.has(id)) throw new Error('Duplicate SVG group ID.')
        groups.set(id, { id, label: attr('aria-label') ?? '' })
      } else if (section === 'av-ports' && classes.includes('av-port')) {
        const owner = get('data-owner'), port = readPort(tag)
        const row = pins.get(owner) ?? { ids: new Set<string>(), ordered: new Map<number, DiagramPort>() }
        const key = port.direction + ':' + port.id
        const order = index(get('data-index'))
        if (row.ids.has(key)) throw new Error('Duplicate SVG port ID.')
        if (row.ordered.has(order)) throw new Error('Duplicate SVG port index.')
        row.ids.add(key)
        row.ordered.set(order, port)
        pins.set(owner, row)
      }
    } else if (depth === 4 && node) {
      const id = required(node, 'data-vertex')
      if (tag.local === 'rect' && classes.includes('av-card')) {
        if (hasBox) throw new Error('Duplicate SVG card rectangle.')
        hasBox = true
        target.node({
          id, title: attribute(node, 'data-title') ?? '', type: attribute(node, 'data-node-type') || undefined,
          position: { x: number(get('x')), y: number(get('y')), z: number(attribute(node, 'data-z') ?? '0') },
          width: number(get('width')), height: number(get('height')),
        })
      } else if (tag.local === 'g' && classes.includes('av-status') && attr('data-progress') !== undefined) {
        const footer = status.get(id)
        const progress = number(get('data-progress'))
        if (!footer || progress < 0 || progress > 1) throw new Error('Invalid SVG progress.')
        footer.progress = progress
      } else if (tag.local === 'foreignObject') {
        target.warn('Custom cards reopen with their titles. Supply your own renderer to restore their design.')
      }
    }
  })
  parser.on('closetag', () => {
    if (depth === 2) section = undefined
    if (depth === 3 && node) {
      if (!hasBox) throw new Error('Missing SVG card rectangle.')
      node = undefined
    }
    depth--
  })
  parser.write(text).close()
  if (!sections.has('av-nodes') || !sections.has('av-edges')) throw new Error('Missing SVG diagram layers.')
  for (const [id, { ordered }] of pins) {
    if (!nodes.has(id)) throw new Error('Unknown SVG port owner.')
    ports.set(id, [...ordered].sort(([a], [b]) => a - b).map(([, port]) => port))
  }
  const regions = new Map<string, DiagramGroup>()
  for (const [id, region] of membership) {
    const group = groups.get(region)
    if (!group) throw new Error('Unknown SVG group.')
    regions.set(id, group)
  }
  if (ports.size) presentation.ports = v => ports.get(v.uuid!) ?? []
  if (regions.size) presentation.nodeGroup = v => regions.get(v.uuid!)
  if (status.size) presentation.nodeStatus = v => status.get(v.uuid!)
  if (endings.size) presentation.edgeEndings = e => endings.get(e.uuid!) ?? {}
  return presentation
}

/** Editable SVG is a view format. Its writer serializes the live diagram. */
export const svg: DiagramFormat = {
  id: 'svg', name: 'SVG', extensions: ['svg'], mime: 'image/svg+xml', matches,
  read(text, target) { readSvg(text, target) },
  readView: readSvg,
  writeView(view) {
    if (!view.toSVG) throw new Error('SVG export requires a rendered Diagram.')
    return view.toSVG()
  },
}
