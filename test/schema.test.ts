// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { Diagram, Graph, type DiagramSchema, type Vertex } from '../src'
import { connection } from '../src/svg'

const nodes: DiagramSchema<Vertex>['nodes'] = {
  source: { title: 'Source', width: 140, className: 'input', ports: [{ direction: 'output', id: 'value' }] },
  step: {
    title: 'Process', height: 110,
    ports: v => [{ direction: 'input', id: 'in', label: v.title + ' in' }, { direction: 'output', id: 'value' }],
    render(vertex) {
      const div = document.createElement('article')
      div.textContent = vertex.title
      return div
    },
  },
}

const ports = { from: 'value', to: 'in' }

it('gives both arrowheads a straight approach on steep card-to-card connections', () => {
  const box = { x: 0, y: 0, width: 144, height: 60 }
  for (const sign of [-1, 1]) {
    const vertical = connection(box, { ...box, x: -180, y: 180 * sign })
    const y = sign > 0 ? 60 : 0
    const end = sign > 0 ? 180 : -120
    expect(vertical.d).toContain(`M 72 ${y} L 72 ${y + 16 * sign} C `)
    expect(vertical.d.endsWith(`-108 ${end - 16 * sign} L -108 ${end}`)).toBe(true)
    const horizontal = connection(box, { ...box, x: 300 * sign, y: 100 })
    const x = sign > 0 ? 144 : 0
    const side = sign > 0 ? 300 : -156
    expect(horizontal.d).toContain(`M ${x} 30 L ${x + 16 * sign} 30 C `)
    expect(horizontal.d.endsWith(`${side - 16 * sign} 130 L ${side} 130`)).toBe(true)
  }
})

function click(element: Element) {
  element.dispatchEvent(new MouseEvent('click', { bubbles: true }))
}

it('uses node and edge types for application cards, named pins, classes and independent endings', () => {
  const d = new Diagram(document.body, {
    schema: { nodes, edges: { handoff: { start: 'diamond', end: 'circle', className: 'handoff' } } },
    autoConnect: { type: 'handoff', title: 'Next' },
  })
  const a = d.addNode({ type: 'source' })
  const b = d.addNode({ type: 'step', title: 'Mix' })
  expect(d.getNode(a.uuid)?.box.width).toBe(140)
  expect(d.getNode(a.uuid)?.group.classList.contains('input')).toBe(true)
  expect(d.getNode(b.uuid)?.box.height).toBe(110)
  expect(d.getNode(b.uuid)?.group.querySelector('article')?.textContent).toBe('Mix')
  const output = d.getPort(a.uuid, 'output', 'value')!
  const input = d.getPort(b.uuid, 'input', 'in')!
  expect(input.getAttribute('aria-label')).toBe('Mix · Mix in')
  click(output)
  click(input)
  expect(d.graph.edges.size).toBe(1)
  const [edge] = d.graph.edges
  expect(edge.data?.diagramPorts).toEqual(ports)
  expect(edge.ports).toBe(edge.data?.diagramPorts)
  expect(edge.type).toBe('handoff')
  expect(edge.title).toBe('Next')
  const path = d.getEdgePath(edge.uuid)!
  expect(path.parentElement?.classList.contains('handoff')).toBe(true)
  expect(path.getAttribute('marker-start')).toContain('diamond-port')
  expect(path.getAttribute('marker-end')).toContain('circle-port')
  expect(d.getPort(a.uuid, 'output', 'value')).toBe(output)
  d.dispose()
})

it('validates manual connection requests and interactive gestures before graph mutation', () => {
  const invalid = vi.fn()
  const d = new Diagram(document.body, {
    schema: { nodes }, autoConnect: true, onInvalidConnection: invalid,
    validateConnection: ({ to }) => to.vertex.title === 'Blocked' ? 'Read only' : true,
  })
  const a = d.addNode({ type: 'source' })
  const b = d.addNode({ type: 'step', title: 'Blocked' })
  const c = d.addNode({ type: 'step' })
  expect(d.canConnect(a, b, { ports })).toBe('Read only')
  expect(() => d.connect(a, b, { ports })).toThrow(/Read only/)
  expect(() => d.connect(a, b, { ports: { ...ports, from: 'in' } })).toThrow(/Unknown/)
  expect(() => d.connect(a, d.graph.createVertex('Foreign'))).toThrow(/belong/)
  expect(d.graph.edges.size).toBe(0)
  click(d.getPort(a.uuid, 'output', 'value')!)
  const blocked = d.getPort(b.uuid, 'input', 'in')!
  expect(blocked.dataset.connectionTarget).toBe('invalid')
  click(blocked)
  expect(invalid.mock.calls[0][1]).toBe('Read only')
  expect(d.graph.edges.size).toBe(0)
  const edge = d.connect(a, c, { ports })
  expect(d.getEdgePath(edge.uuid)?.getAttribute('marker-end')).toContain('-port')
  d.dispose()
})

it.each(['right', 'down', 'left', 'up'] as const)('routes moved %s ports around the cards and straightens both ends', direction => {
  const d = new Diagram(document.body, {
    schema: { nodes, edges: { pair: { start: 'arrow', end: 'arrow' } } },
  })
  const a = d.addNode({ type: 'step' })
  const b = d.addNode({ type: 'step' })
  const edge = d.connect(a, b, { type: 'pair', ports })
  d.arrangeDag({ direction, spacingX: 120, spacingY: 120 })
  const path = d.getEdgePath(edge.uuid)!
  const original = path.getAttribute('d')!
  expect(original).toMatch(/^M [^L]+ L [^C]+ C .* L /)
  const first = d.positionOf(a)!, second = d.positionOf(b)!
  d.setPositions(new Map([[a, second], [b, first]]))
  const detour = path.getAttribute('d')!
  expect(detour).toContain(' Q ')
  const horizontal = direction === 'left' || direction === 'right'
  const sign = direction === 'left' || direction === 'up' ? -1 : 1
  const coords = detour.match(/-?[\d.]+/g)!.map(Number)
  const main = coords.filter((_, i) => (i % 2 === 0) === horizontal)
  expect((main[2] - main[0]) * sign).toBeGreaterThan(16)
  expect((main.at(-1)! - main.at(-2)!) * sign).toBeGreaterThan(16)
  const cross = horizontal ? 'y' : 'x'
  const lane = Number(path.nextElementSibling!.getAttribute(cross))
  const box = d.getNode(a.uuid)!.box
  expect(lane).toBeLessThan(box[cross])
  d.render()
  expect(path.getAttribute('d')).toBe(detour)
  d.setPositions(new Map([[a, first], [b, second]]))
  expect(path.getAttribute('d')).toBe(original)
  d.dispose()
})

it('draws a self-link outside a manually placed card without a layered layout', () => {
  const d = new Diagram(document.body, { schema: { nodes } })
  const a = d.addNode({ type: 'step', position: { x: 900, y: 1200 } })
  const loop = d.connect(a, a, { ports })
  const path = d.getEdgePath(loop.uuid)!
  const y = Number(path.nextElementSibling!.getAttribute('y'))
  expect(y).toBeGreaterThan(1100)
  expect(y).toBeLessThan(1200)
  expect(path.getAttribute('d')).toContain(' Q ')
  d.dispose()
})

it('routes new shortcuts around a card added to the corridor without refitting or reordering', () => {
  const d = new Diagram(document.body, { schema: { nodes } })
  const a = d.addNode({ type: 'step' })
  const b = d.addNode({ type: 'step' })
  d.connect(a, b, { ports })
  d.arrangeDag({ spacingX: 120 })
  d.enableViewport()
  const camera = d.svg.getAttribute('viewBox')
  const before = d.positionOf(b)!
  const c = d.addNode({ type: 'step', position: { x: before.x + 264, y: before.y } })
  const shortcut = d.connect(a, c, { ports, title: 'Direct' })
  const path = d.getEdgePath(shortcut.uuid)!
  const y = () => Number(path.nextElementSibling!.getAttribute('y'))
  expect(y()).toBeGreaterThan(before.y + 110)
  expect(d.positionOf(b)).toEqual(before)
  expect(d.svg.getAttribute('viewBox')).toBe(camera)
  d.setPositions(new Map([[b, { x: before.x, y: 200 }]]))
  expect(y()).toBe(0)
  d.dispose()
})

it('rejects cycles including paths outside a filtered view, self-links and undirected requests only in DAG mode', () => {
  const d = new Diagram(document.body, { schema: { nodes, dag: true }, autoConnect: true })
  const [a, b, c] = ['A', 'B', 'C'].map(title => d.addNode({ type: 'step', title }))
  d.connect(a, b, { ports })
  d.connect(b, c, { ports })
  const view = d.createView(document.body, v => v !== b)
  expect(() => view.connect(c, a)).toThrow(/cycle/)
  expect(() => d.connect(a, a)).toThrow(/cycle/)
  expect(() => d.connect(a, c, { directed: false })).toThrow(/directed/)
  click(d.getPort(c.uuid, 'output', 'value')!)
  const target = d.getPort(a.uuid, 'input', 'in')!
  expect(target.getAttribute('aria-description')).toMatch(/cycle/)
  click(target)
  expect(d.graph.edges.size).toBe(2)
  expect(d.canConnect(a, c)).toBe(true)
  d.connect(a, c)
  expect(d.arrangeDag().size).toBe(3)
  const loose = new Diagram(document.body, d.graph)
  loose.connect(c, a)
  expect(loose.arrangeLayered().size).toBe(3)
  expect(() => loose.arrangeDag()).toThrow()
  const host = document.createElement('div')
  expect(() => new Diagram(host, d.graph, { schema: { dag: true } })).toThrow(/cycle/)
  expect(host.children).toHaveLength(0)
  loose.dispose()
  d.dispose()
})

it('keeps graph direction separate from symbols and pairs undirected adjacency entries one-to-one', () => {
  const d = new Diagram(document.body, {
    schema: { edges: { pair: { directed: false }, sync: { start: 'arrow', end: 'arrow' } } },
  })
  const a = d.addNode(), b = d.addNode()
  const first = d.connect(a, b, { type: 'pair', title: 'Drive' })
  const second = d.connect(a, b, { type: 'pair', title: 'Cable' })
  const sync = d.connect(b, a, { type: 'sync' })
  const reverse = [...d.graph.edges][1]
  expect(d.graph.edges.size).toBe(5)
  expect(d.getEdgePath(first.uuid)).toBe(d.getEdgePath(reverse.uuid))
  expect(d.getEdgePath(first.uuid)?.hasAttribute('marker-end')).toBe(false)
  expect(d.getEdgePath(sync.uuid)?.hasAttribute('marker-start')).toBe(true)
  expect(sync.isDirected()).toBe(true)
  expect(d.svg.querySelectorAll('[data-edge]')).toHaveLength(3)
  d.setHighlight({ edges: [reverse.uuid] })
  expect(d.getEdgePath(first.uuid)?.parentElement?.hasAttribute('data-highlighted')).toBe(true)
  expect(d.disconnect(reverse)).toBe(true)
  expect(d.disconnect(first)).toBe(false)
  expect(d.graph.edges.size).toBe(3)
  expect(d.getEdgePath(first.uuid)).toBeUndefined()
  expect(d.getEdgePath(second.uuid)).toBeDefined()
  expect(d.disconnect(second)).toBe(true)
  expect([...d.graph.edges]).toEqual([sync])
  expect(a.outgoingEdges.size).toBe(0)
  d.dispose()
})

it('allows explicit callbacks to override schema defaults and keep ownership of a port edit', () => {
  const graph = new Graph()
  const onConnect = vi.fn()
  const d = new Diagram(document.body, graph, {
    schema: { nodes, edges: { hidden: { end: 'arrow' } } },
    autoConnect: true, onConnect,
    nodeClass: () => 'custom', layout: () => ({ width: 222 }),
    edgeEndings: () => ({ end: 'none' as const }),
  })
  const a = d.addNode({ type: 'source' }), b = d.addNode({ type: 'step' })
  expect(d.getNode(a.uuid)?.group.classList.contains('custom')).toBe(true)
  expect(d.getNode(a.uuid)?.box.width).toBe(222)
  click(d.getPort(b.uuid, 'input', 'in')!)
  click(d.getPort(a.uuid, 'output', 'value')!)
  expect(onConnect).toHaveBeenCalledOnce()
  expect(graph.edges.size).toBe(0)
  const hidden = d.connect(a, b, { type: 'hidden' })
  expect(d.getEdgePath(hidden.uuid)?.hasAttribute('marker-end')).toBe(false)
  d.dispose()
})
