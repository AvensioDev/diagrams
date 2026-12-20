// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { Diagram, Graph, type DiagramHighlight, type DiagramPort, type Edge, type EdgePorts } from '../src'

function branchingGraph() {
  const graph = new Graph()
  const [start, upper, lower, join, end] = ['Start', 'Upper', 'Lower', 'Join', 'End'].map(name => graph.createVertex(name))
  start.point = { x: 41, y: 75, z: 2 }
  for (const vertex of [start, upper, lower, join, end]) graph.addVertex(vertex)
  const outputs: DiagramPort[] = [{ id: 'value', direction: 'output' }]
  const inputs: DiagramPort[] = [
    { id: 'value', direction: 'input', label: 'First' },
    { id: 'b/"2"', direction: 'input', label: 'Second' },
  ]
  const ports = new Map<Edge, EdgePorts>()
  function link(from: typeof start, to: typeof start, input = 'value') {
    const edge = graph.createEdge(from, to, '')
    ports.set(edge, { from: 'value', to: input })
    return edge
  }
  link(start, upper)
  link(start, lower)
  const first = link(upper, join)
  const second = link(lower, join, 'b/"2"')
  link(join, end)
  const skip = link(start, end, 'b/"2"')
  const onSelectionChange = vi.fn()
  const diagram = new Diagram(document.body, graph, {
    ports: v => v === join || v === end ? [...inputs, ...outputs] : [inputs[0], ...outputs],
    edgePorts: edge => ports.get(edge),
    layout: vertex => ({ width: vertex === lower ? 172 : 140, height: 90 }),
    renderNode: () => document.createElement('article'),
    edgeClass: () => 'custom-edge',
    nodeClass: () => 'custom-node',
    onSelectionChange,
    onConnect: vi.fn(),
  })
  const box = (vertex: typeof start) => diagram.getNode(vertex.uuid)!.box
  const path = (edge: Edge) => diagram.getEdgePath(edge.uuid)!.getAttribute('d')!
  return { diagram, graph, start, upper, lower, join, end, first, second, skip, inputs, box, path, link, onSelectionChange }
}

it('keeps the two inputs distinct by ID across label, port order and position changes', () => {
  const { diagram, start, upper, lower, join, end, inputs, first, second, skip, box, path } = branchingGraph()
  const positions = diagram.arrangeDag()
  expect(positions.size).toBe(5)
  expect(box(upper).x).toBe(box(lower).x)
  expect(box(upper).y + box(upper).height).toBeLessThan(box(lower).y)
  expect(box(join).x).toBeGreaterThan(box(lower).x + box(lower).width)
  expect(box(end).x).toBeGreaterThan(box(join).x + box(join).width)
  expect(start.point).toEqual({ x: 41, y: 75, z: 2 })
  const input = diagram.getPort(join.uuid, 'input', 'value')!
  expect(input).not.toBe(diagram.getPort(join.uuid, 'output', 'value'))
  expect(input).not.toBe(diagram.getPort(end.uuid, 'input', 'value'))
  expect(diagram.getPort(join.uuid, 'output', 'b/"2"')).toBeUndefined()
  expect(path(first).endsWith(`${box(join).x} -15`)).toBe(true)
  expect(path(second).endsWith(`${box(join).x} 15`)).toBe(true)
  expect(path(skip).endsWith(`${box(end).x} 15`)).toBe(true)
  const label = diagram.getEdgePath(skip.uuid)!.nextElementSibling!
  expect(Number(label.getAttribute('y'))).toBeGreaterThan(box(lower).y + box(lower).height)

  input.focus()
  inputs[0].label = 'Renamed'
  inputs.reverse()
  diagram.render()
  expect(diagram.getPort(join.uuid, 'input', 'value')).toBe(input)
  expect(input.getAttribute('aria-label')).toBe('Join · Renamed')
  expect(document.activeElement).toBe(input)
  expect(path(first).endsWith(`${box(join).x} 15`)).toBe(true)
  expect(path(second).endsWith(`${box(join).x} -15`)).toBe(true)
  diagram.dispose()
})

it('reserves space on the active sides of narrow cards and honors display-only ports and custom routing', () => {
  const graph = new Graph()
  const [a, b, c] = ['A', 'B', 'C'].map(title => graph.createVertex(title))
  for (const vertex of [a, b, c]) graph.addVertex(vertex)
  graph.createEdge(a, b)
  graph.createEdge(b, c)
  const skip = graph.createEdge(a, c)
  const inputs: DiagramPort[] = ['x', 'y', 'z'].map(id => ({ id, direction: 'input' }))
  const diagram = new Diagram(document.body, graph, {
    ports: (): DiagramPort[] => [...inputs, { id: 'value', direction: 'output' }],
    edgePorts: () => ({ from: 'value', to: 'x' }),
    layout: () => ({ width: 48, height: 60 }),
    routeEdge: () => ({ d: 'M 1 2 L 3 4', x: 2, y: 3 }),
  })
  const box = () => diagram.getNode(a.uuid)!.box
  expect(box()).toMatchObject({ width: 48, height: 96 })
  const horizontal = diagram.arrangeDag()
  diagram.arrangeDag({ direction: 'down' })
  expect(box()).toMatchObject({ width: 96, height: 60 })
  expect(diagram.getPort(a.uuid, 'input', 'x')!.getAttribute('transform')).toBe('translate(-24 0)')
  expect(diagram.getPort(a.uuid, 'input', 'z')!.getAttribute('transform')).toBe('translate(24 0)')
  expect(diagram.getPort(a.uuid, 'input', 'z')!.hasAttribute('tabindex')).toBe(false)
  expect(diagram.getEdgePath(skip.uuid)!.getAttribute('d')).toBe('M 1 2 L 3 4')
  expect(diagram.arrangeDag()).toEqual(horizontal)
  expect(box()).toMatchObject({ width: 48, height: 96 })
  diagram.dispose()
})

it.each(['right', 'down', 'left', 'up'] as const)('routes a skip edge outside the %s layout and through its own ports', direction => {
  const { diagram, graph, start, upper, lower, end, skip, path, box } = branchingGraph()
  const original = path(skip)
  diagram.arrangeDag({ direction })
  const anchor = (vertex: typeof start, side: 'input' | 'output', id: string) =>
    diagram.getPort(vertex.uuid, side, id)!.getAttribute('transform')!.slice(10, -1)
  const route = path(skip)
  expect(route.startsWith('M ' + anchor(start, 'output', 'value') + ' ')).toBe(true)
  expect(route.endsWith(anchor(end, 'input', 'b/"2"'))).toBe(true)
  const x = direction === 'up' || direction === 'down'
  const label = diagram.getEdgePath(skip.uuid)!.nextElementSibling!
  const cross = Number(label.getAttribute(x ? 'x' : 'y'))
  expect(cross).toBeGreaterThan(x ? box(lower).x + box(lower).width : box(lower).y + box(lower).height)
  const cycle = graph.createEdge(end, start)
  expect(() => diagram.arrangeDag()).toThrow(RangeError)
  expect(path(skip)).toBe(route)
  graph.removeEdge(cycle)
  diagram.resetLayout()
  expect(box(start)).toMatchObject({ x: 41, y: 75 })
  expect(path(skip)).toBe(original)
  expect(box(upper).x).toBe(0)
  diagram.dispose()
})

it('updates highlights independently of selection, focus, camera, manual positions and other views', () => {
  const { diagram, start, upper, join, first, second, skip, box, onSelectionChange } = branchingGraph()
  const other = diagram.createView(document.body, () => true)
  const node = diagram.getNode(start.uuid)!
  const card = node.group.querySelector('article')
  const edge = diagram.getEdgePath(first.uuid)!.parentElement!
  diagram.selectMany([start, join])
  node.group.focus()
  diagram.viewport.setViewBox({ minX: 35, minY: 28, width: 321, height: 123 }, -2)
  const original = diagram.viewport.viewBox
  const manual = { ...box(start) }
  const changed = vi.fn()
  diagram.viewport.onChange(changed)
  const related: DiagramHighlight = { vertices: [start.uuid, upper], edges: [first, skip.uuid] }
  diagram.setHighlight(related)
  expect(node.group.hasAttribute('data-highlighted')).toBe(true)
  expect(edge.hasAttribute('data-highlighted')).toBe(true)
  expect(other.svg.querySelector('[data-highlighted]')).toBeNull()
  diagram.setHighlight({ vertices: [join], edges: [second] })
  expect(node.group.hasAttribute('data-highlighted')).toBe(false)
  expect(edge.hasAttribute('data-highlighted')).toBe(false)
  expect(diagram.svg.querySelectorAll('[data-highlighted]')).toHaveLength(2)
  diagram.clearHighlight()
  expect(diagram.svg.querySelector('[data-highlighted]')).toBeNull()
  expect(node.group.querySelector('article')).toBe(card)
  expect(node.group.classList.contains('custom-node')).toBe(true)
  expect(edge.classList.contains('custom-edge')).toBe(true)
  expect(diagram.selectedVertices).toEqual(new Set([start, join]))
  expect(onSelectionChange).toHaveBeenCalledTimes(1)
  expect(document.activeElement).toBe(node.group)
  expect(diagram.viewport.viewBox).toEqual(original)
  expect(diagram.viewport.zoomCount).toBe(-2)
  expect(changed).not.toHaveBeenCalled()
  expect(box(start)).toEqual(manual)
  diagram.arrangeDag()
  const placed = { ...box(upper) }
  diagram.setHighlight(related)
  diagram.render()
  expect(box(upper)).toEqual(placed)
  expect(diagram.svg.querySelectorAll('[data-highlighted]')).toHaveLength(4)
  diagram.dispose()
})

it.each(['right', 'left', 'down', 'up'] as const)('routes cycles, parallel returns and a self-loop to their real pins going %s', direction => {
  const { diagram, graph, upper, lower, end, start, skip, link, path, box, onSelectionChange } = branchingGraph()
  const first = link(end, upper)
  const second = link(end, upper)
  const self = link(end, end, 'b/"2"')
  const edges = Array.from(graph.edges)
  const edit = vi.fn()
  graph.on('edge:removed', edit)
  graph.on('edge:added', edit)
  const filtered = diagram.createView(document.body, v => v !== end)
  expect(filtered.arrangeDag().size).toBe(4)
  diagram.selectMany([upper, end])
  diagram.setHighlight({ vertices: [upper, end], edges: [first] })
  const selection = diagram.selectedVertices
  const originalPoint = { ...start.point }
  const placed = diagram.arrangeLayered({ direction })
  expect(placed.size).toBe(5)
  const pin = (vertex: typeof end, side: 'input' | 'output', id = 'value') =>
    diagram.getPort(vertex.uuid, side, id)!.getAttribute('transform')!.slice(10, -1)
  const cross = direction === 'up' || direction === 'down' ? 'x' : 'y'
  const track = (edge: Edge) => Number(diagram.getEdgePath(edge.uuid)!.nextElementSibling!.getAttribute(cross))
  for (const edge of [first, second, self]) {
    expect(path(edge).startsWith('M ' + pin(end, 'output') + ' ')).toBe(true)
    expect(path(edge).endsWith(edge === self ? pin(end, 'input', 'b/"2"') : pin(upper, 'input'))).toBe(true)
    expect(diagram.getEdgePath(edge.uuid)!.hasAttribute('marker-end')).toBe(true)
    expect(path(edge)).not.toMatch(/NaN|Infinity/)
    expect(Math.abs(track(edge))).toBeGreaterThan(Math.abs(box(upper)[cross]))
  }
  expect(new Set([first, second, self, skip].map(track)).size).toBe(4)
  const routes = edges.map(path)
  const extent = diagram.viewport.viewBox
  const mainEnd = direction === 'up' || direction === 'left' ? -1 : 1
  const finish = cross === 'x'
    ? (mainEnd > 0 ? extent.minY + extent.height - box(end).y - box(end).height : box(end).y - extent.minY)
    : (mainEnd > 0 ? extent.minX + extent.width - box(end).x - box(end).width : box(end).x - extent.minX)
  expect(finish).toBeGreaterThan(24)
  diagram.updateVertex(end)
  diagram.render()
  expect(edges.map(path)).toEqual(routes)
  diagram.viewport.setViewBox({ minX: 12, minY: 22, width: 360, height: 280 }, -2)
  const camera = diagram.viewport.viewBox
  expect(diagram.arrangeLayered({ direction })).toEqual(placed)
  expect(() => diagram.arrangeDag()).toThrow(RangeError)
  expect(edges.map(path)).toEqual(routes)
  expect(diagram.viewport.viewBox).toEqual(camera)
  expect(diagram.selectedVertices).toEqual(selection)
  expect(onSelectionChange).toHaveBeenCalledTimes(1)
  expect(diagram.svg.querySelectorAll('[data-highlighted]')).toHaveLength(3)
  expect(start.point).toEqual(originalPoint)
  expect(first.from).toBe(end)
  expect(first.to).toBe(upper)
  expect(graph.edges).toEqual(new Set(edges))
  expect(edit).not.toHaveBeenCalled()
  expect(filtered.getNode(lower.uuid)).toBeDefined()
  expect(filtered.getEdgePath(first.uuid)).toBeUndefined()
  diagram.dispose()
})

it('supports loops without ports, custom paths and actions on the original back edge', () => {
  const graph = new Graph()
  const a = graph.createVertex('A'), b = graph.createVertex('B')
  graph.addVertex(a)
  graph.addVertex(b)
  graph.createEdge(a, b)
  const back = graph.createEdge(b, a, 'Repeat')
  const run = vi.fn()
  const view = new Diagram(document.body, graph, { edgeAction: { label: 'Edit', run } })
  view.arrangeLayered()
  const route = view.getEdgePath(back.uuid)!
  expect(route.getAttribute('d')).toMatch(/^M 472 0 .*L 0 0$/)
  expect(Number(route.nextElementSibling!.getAttribute('y'))).toBeLessThan(-30)
  route.parentElement!.querySelector('.av-action')!.dispatchEvent(new MouseEvent('click'))
  expect(run.mock.calls[0][0]).toBe(back)
  const custom = view.createView(document.body, () => true, {
    routeEdge: () => ({ d: 'M 1 1 L 2 2', x: 1, y: 1 }),
  })
  custom.arrangeLayered()
  expect(custom.getEdgePath(back.uuid)!.getAttribute('d')).toBe('M 1 1 L 2 2')
  graph.removeEdge(back)
  expect(view.arrangeDag()).toEqual(view.arrangeLayered())
  expect(view.getEdgePath(back.uuid)).toBeUndefined()
  view.dispose()
})

it('keeps bends in a narrow gap and draws open arrowheads ahead of the destination pin', () => {
  const { diagram, end, join, link, path, box } = branchingGraph()
  const loop = link(join, join)
  const forward = join.getEdgeTo(end)!.uuid!
  diagram.arrangeLayered({ spacingX: 8 })
  const left = box(join).x + box(join).width
  const right = box(end).x
  const xs = (d: string) => d.match(/-?\d+(?:\.\d+)?/g)!.map(Number).filter((_, index) => index % 2 === 0)
  const line = diagram.getEdgePath(forward)!
  expect(xs(line.getAttribute('d')!).every(x => x >= left && x <= right)).toBe(true)
  expect(Math.max(...xs(path(loop)))).toBeLessThan(right)
  const marker = diagram.svg.querySelector(line.getAttribute('marker-end')!.slice(4, -1))!
  expect(marker.querySelector('path')!.getAttribute('d')).not.toMatch(/z/i)
  expect(Number(marker.getAttribute('refX'))).toBeGreaterThan(Number(marker.getAttribute('markerWidth')))
  diagram.dispose()
})
