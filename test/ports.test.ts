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
  return { graph, a, b, c, diagram, onConnect, onInvalidConnection, port, update, outputs, inputs }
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
  expect(diagram.svg.querySelector('[data-connection-target]')).toBeNull()
  click(out)
  outputs.length = 0
  update()
  expect(node.group.querySelector('.av-status')).toBeNull()
  expect(node.group.hasAttribute('data-status')).toBe(false)
  expect(port('out')).toBeNull()
  expect(port('in').hasAttribute('aria-description')).toBe(false)
  click(port('in'))
  diagram.dispose()
  click(out)
  expect(onConnect).not.toHaveBeenCalled()
})

it('previews valid and rejected destinations, announces the reason and checks again on submission', () => {
  const { diagram, b, port, inputs, onConnect, onInvalidConnection } = editor()
  const out = port('out'), wrong = port('wrong'), accepted = port('in')
  const status = diagram.svg.querySelector('[role=status]')!
  out.focus()
  keyboard(out, 'Enter')
  expect(out.hasAttribute('data-connection-target')).toBe(false)
  expect(accepted.dataset.connectionTarget).toBe('valid')
  expect(wrong.dataset.connectionTarget).toBe('invalid')
  expect(wrong.getAttribute('aria-description')).toBe('Type mismatch')
  wrong.focus()
  expect(status.textContent).toContain('Type mismatch')
  expect(onInvalidConnection).not.toHaveBeenCalled()
  expect(onConnect).not.toHaveBeenCalled()

  inputs[0].type = 'text'
  diagram.updateVertex(b)
  expect(document.activeElement).toBe(wrong)
  expect(wrong.dataset.connectionTarget).toBe('valid')
  expect(status.textContent).not.toContain('Type mismatch')
  inputs[0].type = 'number'
  keyboard(wrong, ' ')
  expect(onConnect).not.toHaveBeenCalled()
  expect(onInvalidConnection).toHaveBeenCalledTimes(1)
  expect(status.textContent).toContain('Type mismatch')
  expect(diagram.svg.querySelector('[data-connection-target]')).toBeNull()
  keyboard(wrong, 'Escape')
  expect(status.textContent).toBe('')
  expect(status.hasAttribute('aria-label')).toBe(false)
  expect(status.hasAttribute('data-invalid')).toBe(false)
  diagram.dispose()
})

it('checks reverse gestures from output to input and shows a fallback for boolean rejections', () => {
  const { diagram, graph, a, b, outputs, inputs } = editor()
  const onConnect = vi.fn(), onInvalidConnection = vi.fn()
  const second = new Diagram(document.body, graph, {
    ports: v => v === a ? outputs : v === b ? inputs : [],
    validateConnection: ({ from, to }) => from.vertex === a && to.vertex === b && to.port.id === 'in',
    onConnect, onInvalidConnection,
  })
  const input = second.getPort(b.uuid, 'input', 'wrong')!
  const output = second.getPort(a.uuid, 'output', 'out')!
  click(input)
  expect(output.dataset.connectionTarget).toBe('invalid')
  expect(diagram.svg.querySelector('[data-connection-target]')).toBeNull()
  output.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))
  expect(second.svg.querySelector('[role=status]')!.textContent).toContain('Connection not allowed')
  click(output)
  expect(onConnect).not.toHaveBeenCalled()
  expect(onInvalidConnection).toHaveBeenCalledTimes(1)
  click(second.getPort(b.uuid, 'input', 'in')!)
  expect(output.dataset.connectionTarget).toBe('valid')
  click(output)
  expect(onConnect).toHaveBeenCalledTimes(1)
  expect(onConnect.mock.calls[0][0].from.vertex).toBe(a)
  expect(second.svg.querySelector('[data-connection-target]')).toBeNull()
  expect(second.svg.querySelector('[role=status]')!.textContent).toBe('')
  second.dispose()
  diagram.dispose()
})

it('reveals a keyboard destination outside the view without changing zoom, selection or layout', () => {
  const { diagram, a, b, port } = editor()
  diagram.arrangeDag()
  diagram.select(a)
  const origin = diagram.getNode(b.uuid)!.box
  const { viewport } = diagram
  viewport.setViewBox({ minX: 152, minY: -40, width: 80, height: 80 }, -3)
  port('out').focus()
  keyboard(port('out'), 'Enter')
  port('in').focus()
  expect(viewport.viewBox).toEqual({ minX: origin.x - 40, minY: -28, width: 80, height: 80 })
  expect(viewport.zoomCount).toBe(-3)
  expect(diagram.selectedVertices).toEqual(new Set([a]))
  expect(diagram.getNode(b.uuid)!.box).toBe(origin)
  expect(port('in').dataset.connectionTarget).toBe('valid')
  keyboard(port('in'), 'Escape')
  expect(document.activeElement).toBe(port('out'))
  expect(viewport.viewBox.minX).toBe(152)
  diagram.dispose()
})

it('keeps an open diagnostic readable across zoom, relabeling and a rejected submission', () => {
  const { diagram, b, port, inputs, onInvalidConnection } = editor()
  diagram.arrangeDag()
  Object.defineProperties(diagram.svg, { clientWidth: { value: 600 }, clientHeight: { value: 300 } })
  diagram.viewport.setViewBox({ minX: 0, minY: -150, width: 600, height: 300 })
  click(port('out'))
  port('wrong').focus()
  const hint = diagram.svg.querySelector('[role=status]')!
  const reason = hint.lastElementChild
  expect(reason?.textContent).toContain('Type mismatch')
  expect(hint.getAttribute('transform')).toContain('scale(1)')
  diagram.viewport.setZoomFactor(2)
  expect(hint.getAttribute('transform')).toContain('scale(0.5)')
  expect(hint.lastElementChild).toBe(reason)
  expect(onInvalidConnection).not.toHaveBeenCalled()
  keyboard(port('wrong'), 'Enter')
  inputs[0].label = 'Count'
  diagram.updateVertex(b)
  diagram.viewport.setZoomFactor(1)
  expect(hint.textContent).toContain('Review · Count')
  expect(hint.textContent).toContain('Type mismatch')
  expect(hint.getAttribute('transform')).toContain('scale(1)')
  expect(onInvalidConnection).toHaveBeenCalledTimes(1)
  diagram.dispose()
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
  expect(port('in').dataset.connectionTarget).toBe('valid')
  pointer(port('wrong'), 'pointermove', 20)
  expect(diagram.svg.querySelector('[role=status]')!.textContent).toContain('Type mismatch')
  pointer(port('in'), 'pointercancel', 30)
  expect(diagram.svg.querySelector('.av-preview')).toBeNull()
  expect(diagram.svg.querySelector('[data-connection-target]')).toBeNull()
  expect(diagram.svg.querySelector('[role=status]')!.textContent).toBe('')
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

it('leaves the decision to connect a cycle to the application, independently of the layout', () => {
  let allowed = false
  const graph = new Graph()
  const a = graph.createVertex('Draft'), b = graph.createVertex('Review')
  graph.addVertex(a)
  graph.addVertex(b)
  graph.createEdge(a, b, 'Submit')
  const diagram = new Diagram(document.body, graph, {
    ports: (): DiagramPort[] => [{ direction: 'input', id: 'in' }, { direction: 'output', id: 'out' }],
    edgePorts: () => ({ from: 'out', to: 'in' }),
    validateConnection: () => allowed || 'Read only',
    onConnect({ from, to }) {
      graph.createEdge(from.vertex, to.vertex, 'Revise')
      diagram.arrangeLayered()
    },
  })
  diagram.arrangeLayered()
  const source = diagram.getPort(b.uuid, 'output', 'out')!
  const target = diagram.getPort(a.uuid, 'input', 'in')!
  click(source)
  expect(target.getAttribute('aria-description')).toBe('Read only')
  click(target)
  expect(graph.edges.size).toBe(1)
  allowed = true
  keyboard(source, 'Enter')
  expect(target.dataset.connectionTarget).toBe('valid')
  keyboard(target, ' ')
  expect(graph.edges.size).toBe(2)
  const back = b.getEdgeTo(a)!
  expect(diagram.getEdgePath(back.uuid!)!.getAttribute('d')!.endsWith(' L 0 0')).toBe(true)
  expect(() => diagram.arrangeDag()).toThrow(RangeError)
  diagram.dispose()
})
