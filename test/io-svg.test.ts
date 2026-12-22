// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { Diagram, exportSvgString, type DiagramPort } from '@avensio/diagrams'
import { DiagramIO, GraphIO, diagramFormats, graphFormats, svg } from '@avensio/diagrams/io'

const io = new DiagramIO()
const views: { dispose(): void }[] = []
function use<T extends { dispose(): void }>(view: T) {
  views.push(view)
  return view
}

afterEach(() => {
  for (const view of views.splice(0).reverse()) view.dispose()
  document.body.replaceChildren()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function parse(text: string) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml')
  expect(doc.querySelector('parsererror')).toBeNull()
  return doc.documentElement
}

it('writes the actual SVG, including synchronous edits, and reopens its native card rectangles', async () => {
  const view = use(new Diagram(document.body, {
    layout: () => ({ width: 145, height: 101 }),
    nodeStatus: () => ({ label: 'Waiting', progress: 0.125 }),
    nodeGroup: () => ({ id: 'release', label: 'Release & review' }),
  }))
  view.graph.title = 'Graph "A" & B'
  const a = view.addNode({ title: 'Review <XML>\n& café 🧩', type: 'step', position: { x: -55.25, y: 1.75, z: 8 } })
  const b = view.addNode({ title: '', position: { x: 210, y: -30 } })
  const first = view.connect(a, b, { title: 'after "two" days & <one>\nmore', type: 'delay' })
  first.weight = -2.25
  const link = view.connect(a, b, { directed: false, title: 'both' })
  const loop = view.connect(b, b)
  const text = view.toSVG()
  const xml = parse(text)
  expect(xml.localName).toBe('svg')
  expect(xml.querySelectorAll('.av-card')).toHaveLength(2)
  expect(xml.querySelectorAll('[data-edge]')).toHaveLength(3)
  expect(xml.querySelector('metadata,script')).toBeNull()
  expect(xml.querySelector('.av-link')?.getAttribute('d')).toBe(view.getEdgePath(first.uuid)?.getAttribute('d'))
  expect(xml.querySelector('.av-link')?.getAttribute('marker-end')).toMatch(/^url\(#av-arrow-/)
  expect(xml.querySelector('style')?.textContent).toContain('.av-card')
  expect(text).not.toContain('graphml')
  expect(io.detect(text, { fileName: 'wrong.dot' })).toBe(svg)
  const file = await io.write(view, 'svg')
  expect(file.format).toBe(svg)
  expect(file.text).toBe(text)
  expect(file.text).toBe(exportSvgString(view.svg))
  const result = await io.read('<?xml version="1.0"?>\n<!-- demo -->\n' + text)
  expect(result.graph.uuid).toBe(view.graph.uuid)
  expect(result.graph.title).toBe(view.graph.title)
  expect(result.format).toBe(svg)
  expect(result.warnings).toEqual([])
  const [copy, other] = result.graph.vertices
  expect(copy).toMatchObject({ uuid: a.uuid, type: 'step', title: a.title, point: { x: -55.25, y: 1.75, z: 8 } })
  expect(other.title).toBe('')
  expect(result.layout(copy)).toEqual({ width: 145, height: 101 })
  const [directed, both, reverse, self] = result.graph.edges
  expect(directed).toMatchObject({ uuid: first.uuid, title: first.title, type: 'delay', weight: -2.25 })
  expect(both.uuid).toBe(link.uuid)
  expect(both.isDirected()).toBe(false)
  expect(reverse.to).toBe(copy)
  expect(self.uuid).toBe(loop.uuid)
  expect(self.from).toBe(self.to)
  const reopened = use(new Diagram(document.body, result.graph, result))
  expect(reopened.getNode(copy.uuid)?.box).toEqual(view.getNode(a.uuid)?.box)
  expect(reopened.svg.querySelector('[data-group] text')?.textContent).toBe('Release & review')
  expect(reopened.svg.querySelector('.av-status text')?.textContent).toContain('Waiting')
  expect(reopened.svg.querySelector('.av-status rect')?.getAttribute('width')).toBe(String(125 * .125))
  expect(reopened.svg.querySelectorAll('[data-edge]')).toHaveLength(3)
  reopened.setPositions(new Map([[copy, { x: 29, y: 30 }]]))
  copy.title = 'Changed'
  reopened.updateVertex(copy)
  const twice = await io.read(reopened.toSVG())
  expect([...twice.graph.vertices][0]).toMatchObject({ title: 'Changed', point: { x: 29, y: 30, z: 8 } })
  expect(a.title).not.toBe('Changed')
})

it('preserves pin order, custom endings and layered routing through a browser file', async () => {
  const pins: DiagramPort[] = [
    { id: 'one', direction: 'input', label: 'Left', type: 'image' },
    { id: 'two & "more"', direction: 'input', label: 'Right' },
    { id: 'one', direction: 'output' },
  ]
  const view = use(new Diagram(document.body, {
    ports: () => pins, edgeEndings: () => ({ start: 'diamond', end: 'triangle' }),
  }))
  const [a, b, c] = ['Source', 'Step', 'Join'].map(title => view.addNode({ title }))
  const ports = { from: pins[2].id, to: pins[1].id }
  view.connect(a, b, { ports })
  view.connect(b, c, { ports })
  const skip = view.connect(a, c, { ports, title: 'Direct' })
  view.connect(c, a, { ports, title: 'Back' })
  view.arrangeLayered({ direction: 'down', spacingY: 99 })
  const direct = await io.read(view.svg)
  expect(direct.graph.vertices.size).toBe(3)
  expect(direct.initialRouting?.direction).toBe('down')
  expect(view.svg.parentNode).toBe(document.body)
  const text = new XMLSerializer().serializeToString(view.svg)
  const bytes = new TextEncoder().encode(text)
  const result = await io.readFile({ size: bytes.length, name: 'file.SVG', type: 'image/svg+xml', arrayBuffer: async () => bytes.buffer })
  const stored = [...result.graph.edges].find(edge => edge.uuid === skip.uuid)!
  expect(stored.ports).toEqual(ports)
  const next = use(new Diagram(document.body, result.graph, result))
  const [from, , to] = result.graph.vertices
  expect(next.portsOf(to)).toEqual(pins)
  expect(next.canConnect(from, to, { ports })).toBe(true)
  expect(next.getPort(c.uuid, 'input', ports.to)?.getAttribute('transform')).toBe(view.getPort(c.uuid, 'input', ports.to)?.getAttribute('transform'))
  for (const edge of view.graph.edges) {
    const path = next.getEdgePath(edge.uuid)!
    expect(path.getAttribute('d')).toBe(view.getEdgePath(edge.uuid)?.getAttribute('d'))
    expect(path.getAttribute('marker-start')).toContain('diamond-port')
    expect(path.getAttribute('marker-end')).toContain('triangle-port')
  }
  const route = next.getEdgePath(skip.uuid)!.getAttribute('d')
  next.setPositions(new Map([[from, { x: 700, y: 80 }]]))
  expect(next.getEdgePath(skip.uuid)!.getAttribute('d')).not.toBe(route)
})

it('keeps graph data, hidden vertices and transient controls out of the picture and leaves the live view intact', async () => {
  const parent = use(new Diagram(document.body))
  const a = parent.addNode({ title: 'First', data: { private: 'do-not-share' } })
  const b = parent.addNode({ title: 'Last' })
  const hidden = parent.addNode({ title: 'Hidden vertex' })
  const edge = parent.connect(a, b, { title: 'Next' })
  parent.connect(a, hidden, { title: 'Hidden edge' })
  const view = use(parent.createView(document.body, v => v !== hidden, {
    edgeAction: { label: 'Insert', run: () => {} }, edgePorts: () => ({ from: 'out', to: 'in' }),
  }))
  view.setPositions(new Map([[a, { x: -51, y: 88, z: 3 }]]))
  view.viewport.setViewBox({ minX: -89.5, minY: 21, width: 550, height: 120 }, 2)
  view.select(a)
  view.setHighlight({ vertices: [a], edges: [edge] })
  const original = view.svg.outerHTML, camera = view.viewport.snapshot()
  const text = view.toSVG()
  const root = parse(text)
  expect(text).not.toMatch(/do-not-share|Hidden vertex|Hidden edge/)
  expect(root.querySelector('.av-highlight,.av-action,[aria-pressed],[data-highlighted]')).toBeNull()
  expect(view.svg.outerHTML).toBe(original)
  expect(view.selectedVertices).toEqual(new Set([a]))
  expect(view.viewport.snapshot()).toEqual(camera)
  expect(a.point).toBeUndefined()
  const result = await io.read(text)
  expect(result.graph.vertices.size).toBe(2)
  expect([...result.graph.edges][0].ports).toEqual({ from: 'out', to: 'in' })
  const restored = use(new Diagram(document.body, result.graph, result))
  expect(restored.viewport.viewBox).toEqual(view.viewport.viewBox)
  expect(restored.getNode(a.uuid)?.box).toMatchObject({ x: -51, y: 88 })
  expect(restored.selectedVertices.size).toBe(0)
})

it('never mounts imported HTML, scripts, styles, event handlers or nested diagram elements', async () => {
  const view = use(new Diagram(document.body, { renderNode() {
    const card = document.createElement('article')
    card.textContent = 'Special card'
    return card
  } }))
  const v = view.addNode({ title: '<img src=x onerror=alert(1)>' })
  const text = view.toSVG().replace('<defs>', '<defs><script>alert(1)</script><style>.bad { color: red }</style>')
    .replace('<rect ', '<rect onclick="alert(1)" ')
    .replace('</foreignObject>', '<svg><g class="av-nodes"><g class="av-node" data-vertex="wrong"/></g></svg></foreignObject>')
  expect(text).toContain('Special card')
  const result = await io.read(text)
  expect(result.graph.vertices.size).toBe(1)
  expect(result.warnings.join(' ')).toContain('Custom cards')
  const copy = use(new Diagram(document.body, result.graph, result))
  expect(copy.getNode(v.uuid)!.group.getAttribute('aria-label')).toBe(v.title)
  expect(copy.svg.querySelector('script, [onclick], article, img, foreignObject')).toBeNull()
  expect(copy.svg.outerHTML).not.toContain('.bad')
})

it('rejects invalid SVG, incomplete semantics, DTDs and broken endpoints before replacing a diagram', async () => {
  const view = use(new Diagram(document.body))
  const a = view.addNode(), b = view.addNode()
  view.connect(a, b)
  const text = view.toSVG()
  const mutations: [string, RegExp][] = [
    ['<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>', /editable SVG/],
    [text.replace('data-av-diagram="1"', 'data-av-diagram="9"'), /version/],
    ['<!DOCTYPE svg>' + text, /document types/],
    [text.replace('data-directed="true"', 'data-directed="maybe"'), /direction/],
    [text.replace('data-weight="0"', 'data-weight="Infinity"'), /number/],
    [text.replace('data-to="' + b.uuid + '"', 'data-to="missing"'), /endpoint/],
    [text.replace('data-vertex="' + b.uuid + '"', 'data-vertex="' + a.uuid + '"'), /Duplicate node/],
    [text.replace('class="av-card"', 'class="other"'), /rectangle/],
    [text.replace(/viewBox="[^"]+"/, 'viewBox="0 0 -12 1"'), /viewBox/],
    [text.replace('</svg>', ''), /unclosed|unexpected/i],
  ]
  for (const [invalid, error] of mutations) await expect(io.read(invalid)).rejects.toThrow(error)
  await expect(io.read(text, { page: 1 })).rejects.toThrow(/one page/)
  expect(view.getNode(a.uuid)).toBeDefined()
})

it('scopes SVG support to the diagram registry and keeps concurrent reads independent', async () => {
  expect(diagramFormats).toContain(svg)
  expect(graphFormats).not.toContain(svg)
  expect(io.detect('', { mime: 'image/svg+xml;charset=utf-8' })).toBe(svg)
  expect(io.detect('', { fileName: 'View.SVG' })).toBe(svg)
  const registry = new GraphIO()
  const shared = new DiagramIO(registry)
  expect(shared.formats).not.toContain(svg)
  shared.register(svg)
  expect(registry.formats).toContain(svg)
  const first = use(new Diagram(document.body, { ports: () => [{ direction: 'input', id: 'a' }] }))
  const second = use(new Diagram(document.body))
  first.addNode()
  const left = first.toSVG(), right = second.toSVG()
  const [one, two] = await Promise.all([shared.read(left), shared.read(right)])
  expect(one.ports?.([...one.graph.vertices][0])[0].id).toBe('a')
  expect(two.ports).toBeUndefined()
  expect(two.graph.vertices.size).toBe(0)
  expect((await registry.read(left)).graph.vertices.size).toBe(1)
  await expect(io.write(first.graph, 'svg')).rejects.toThrow(/rendered Diagram/)
})

it('downloads a current document even without autofit and leaves the application camera alone', async () => {
  const view = use(new Diagram(document.body, { autoFit: false }))
  view.addNode({ title: 'Wide', position: { x: -1800, y: 920 } })
  view.render()
  view.graph.title = 'New document title'
  expect(view.svg.hasAttribute('viewBox')).toBe(false)
  const capture = vi.fn((_blob: Blob) => 'blob:local')
  const release = vi.fn()
  vi.stubGlobal('URL', { createObjectURL: capture, revokeObjectURL: release })
  let name = ''
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    name = this.download
  })
  view.exportSVG('review.svg')
  expect(name).toBe('review.svg')
  expect(capture).toHaveBeenCalledOnce()
  expect(release).toHaveBeenCalledWith('blob:local')
  const blob = capture.mock.calls[0][0]
  expect(blob.type).toBe('image/svg+xml;charset=utf-8')
  const result = await io.readFile(blob)
  expect(result.graph.title).toBe(view.graph.title)
  expect(result.initialViewBox).toEqual({ minX: -1824, minY: 896, width: 240, height: 108 })
  expect(view.svg.hasAttribute('viewBox')).toBe(false)
})

it('keeps the orbit projection in the picture and restores the underlying 2D coordinates for editing', async () => {
  const view = use(new Diagram(document.body))
  const point = { x: -45, y: 780, z: 13 }
  const a = view.addNode({ title: 'Front', position: point })
  const b = view.addNode({ title: 'Back', position: { x: 255, y: 781, z: -13 } })
  view.connect(a, b)
  const orbit = view.enableOrbit({ inertia: false })
  orbit.rotate(0.25, 0.1)
  const pose = orbit.pose()
  const file = await io.write(view, 'svg')
  expect(parse(file.text).querySelector('.av-node')!.getAttribute('transform')).toContain('scale(')
  const result = await io.read(file.text)
  expect(result.warnings.join(' ')).toContain('3D projection')
  expect(result.initialViewBox).toBeUndefined()
  expect([...result.graph.vertices].find(v => v.uuid === a.uuid)?.point).toEqual(point)
  expect(orbit.pose()).toEqual(pose)
  const copy = use(new Diagram(document.body, result.graph, result))
  expect(copy.svg.hasAttribute('data-orbit')).toBe(false)
  expect(copy.getNode(a.uuid)?.box).toMatchObject({ x: point.x, y: point.y })
})

it('rejects damaged port declarations and group membership', async () => {
  const view = use(new Diagram(document.body, {
    ports: () => [{ id: 'a', direction: 'input' }, { id: 'b', direction: 'input' }],
    nodeGroup: () => ({ id: 'group', label: 'Region' }),
  }))
  const vertex = view.addNode()
  const text = view.toSVG()
  await expect(io.read(text.replace('data-port="b"', 'data-port="a"'))).rejects.toThrow(/Duplicate SVG port ID/)
  await expect(io.read(text.replace('data-index="1"', 'data-index="0"'))).rejects.toThrow(/Duplicate SVG port index/)
  await expect(io.read(text.replace('data-owner="' + vertex.uuid + '"', 'data-owner="unknown"'))).rejects.toThrow(/owner/)
  await expect(io.read(text.replace('data-node-group="group"', 'data-node-group="other"'))).rejects.toThrow(/Unknown SVG group/)
})
