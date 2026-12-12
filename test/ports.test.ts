// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { Diagram, Graph, type DiagramPort, type NodeStatus } from '../src'

function keyboard(target: Element, key: string) {
  target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key }))
}

function click(target: Element) {
  target.dispatchEvent(new MouseEvent('click', { bubbles: true }))
}

function editor() {
  const graph = new Graph()
  const [a, b, c] = ['Start', 'Review', 'End'].map(name => graph.createVertex(name))
  for (const vertex of [a, b, c]) graph.addVertex(vertex)
  graph.createEdge(a, b)
  graph.createEdge(a, c)
  graph.createEdge(b, c)
  const onConnect = vi.fn(), onInvalidConnection = vi.fn()
  const outputs: DiagramPort[] = [{ id: 'out', type: 'text', direction: 'output' }]
  const inputs: DiagramPort[] = [
    { id: 'wrong', type: 'number', direction: 'input' },
    { id: 'in', type: 'text', direction: 'input', label: 'Accept text' },
  ]
  let status: NodeStatus | undefined = { label: 'Working', progress: 0.3 }
  const diagram = new Diagram(document.body, graph, {
    ports: v => v === a ? outputs : v === b ? inputs : [],
    onConnect, onInvalidConnection, keyboardNavigation: true,
    edgePorts: edge => edge.from === a && edge.to === b ? { from: 'out', to: 'in' } : undefined,
    nodeStatus: v => v === a ? status : undefined,
    validateConnection: ({ from, to }) => from.port.type === to.port.type || 'Type mismatch',
  })
  const port = (id: string) => diagram.svg.querySelector<SVGGElement>('[data-port="' + id + '"]')!
  const update = (value?: NodeStatus) => { status = value; diagram.updateVertex(a) }
  return { graph, a, b, c, diagram, onConnect, onInvalidConnection, port, update, outputs }
}

it('routes by endpoint, validates before submitting and leaves graph mutations to the application', () => {
  const { graph, a, b, diagram, onConnect, onInvalidConnection, port } = editor()
  diagram.arrangeDag()
  const edge = a.getEdgeTo(b)!
  expect(diagram.getEdgePath(edge.uuid!)!.getAttribute('d')).toMatch(/^M 192 0 C .*280 12$/)
  expect(port('in').getAttribute('aria-label')).toBe('Review · Accept text')
  click(port('out'))
  click(port('wrong'))
  expect(onConnect).not.toHaveBeenCalled()
  expect(onInvalidConnection.mock.calls[0][1]).toBe('Type mismatch')
  keyboard(port('in'), 'Enter')
  expect(port('in').getAttribute('aria-pressed')).toBe('true')
  keyboard(port('out'), ' ')
  expect(onConnect).toHaveBeenCalledTimes(1)
  const [connection] = onConnect.mock.calls[0]
  expect(connection.from.vertex).toBe(a)
  expect(connection.to.vertex).toBe(b)
  expect(connection.from.port.id).toBe('out')
  expect(connection.to.port.id).toBe('in')
  expect(diagram.selectedVertices.size).toBe(0)
  expect(graph.edges.size).toBe(3)
  expect(b.indeg()).toBe(1)
  diagram.dispose()
})

it('keeps focus across progress updates and cancels pending endpoints on Escape, disappearance and disposal', () => {
  const { a, diagram, onConnect, port, update, outputs } = editor()
  const out = port('out')
  out.focus()
  keyboard(out, 'Enter')
  update({ label: 'Ready', progress: 2 })
  const node = diagram.getNode(a.uuid)!
  expect(document.activeElement).toBe(out)
  expect(node.group.getAttribute('aria-label')).toBe('Start · Ready · 100%')
  expect(node.group.querySelectorAll('.av-status')).toHaveLength(1)
  expect(node.group.querySelector('.av-status rect')!.getAttribute('width')).toBe('172')
  keyboard(port('in'), 'Escape')
  expect(document.activeElement).toBe(out)
  expect(out.getAttribute('aria-pressed')).toBe('false')
  click(out)
  outputs.length = 0
  update()
  expect(node.group.querySelector('.av-status')).toBeNull()
  expect(node.group.hasAttribute('data-status')).toBe(false)
  expect(port('out')).toBeNull()
  click(port('in'))
  diagram.dispose()
  click(out)
  expect(onConnect).not.toHaveBeenCalled()
})

it('supports pointer drawing, cancellation and repeated redraws without duplicate requests', () => {
  const { diagram, onConnect, port } = editor()
  diagram.arrangeDag()
  diagram.enableViewport()
  diagram.render()
  const pointer = (element: Element, name: string, clientX: number) => {
    element.dispatchEvent(new PointerEvent(name, { bubbles: true, pointerId: 7, clientX, button: 0 }))
  }
  pointer(port('out'), 'pointerdown', 1)
  pointer(port('out'), 'pointermove', 8)
  expect(diagram.svg.querySelector('.av-preview')).not.toBeNull()
  pointer(port('in'), 'pointercancel', 30)
  expect(diagram.svg.querySelector('.av-preview')).toBeNull()
  expect(onConnect).not.toHaveBeenCalled()
  pointer(port('out'), 'pointerdown', 1)
  pointer(port('out'), 'pointermove', 8)
  pointer(port('in'), 'pointerup', 30)
  expect(onConnect).toHaveBeenCalledTimes(1)
  expect(diagram.svg.querySelector('.av-preview')).toBeNull()
  diagram.dispose()
})

it('uses view-local DAG positions and directional keyboard navigation', () => {
  const { a, b, c, graph, diagram } = editor()
  const view = diagram.createView(document.body, v => v !== b)
  const other = view.arrangeDag()
  const positions = diagram.arrangeDag()
  expect(other.get(c)!.x).toBeLessThan(positions.get(c)!.x)
  const node = (v: typeof a) => diagram.getNode(v.uuid)!.group
  node(a).focus()
  keyboard(node(a), 'ArrowRight')
  expect(document.activeElement).toBe(node(b))
  keyboard(node(b), 'Enter')
  expect(diagram.selectedVertices.has(b)).toBe(true)
  keyboard(node(b), 'End')
  expect(document.activeElement).toBe(node(c))
  keyboard(node(c), 'Home')
  expect(document.activeElement).toBe(node(a))
  graph.createEdge(c, a)
  expect(() => diagram.arrangeDag()).toThrow(/acyclic/)
  expect(diagram.getNode(c.uuid)!.box.x).toBe(positions.get(c)!.x)
  diagram.dispose()
})
