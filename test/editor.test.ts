// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { Diagram, type Vertex } from '../src'

function key(target: Element, key: string, extra: KeyboardEventInit = {}) {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key, ...extra })
  target.dispatchEvent(event)
  return event.defaultPrevented
}

function pointer(target: EventTarget, name: string, x: number, y: number, right = false, id = 1) {
  target.dispatchEvent(new PointerEvent('pointer' + name, {
    bubbles: true, cancelable: true, clientX: x, clientY: y, isPrimary: true,
    pointerId: id, button: right ? 2 : 0, ctrlKey: right,
  }))
}

function sized(d: Diagram) {
  vi.spyOn(d.svg, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 800, 400))
  d.enableViewport()
  d.viewport.setViewBox({ minX: 100, minY: 0, width: 400, height: 200 })
}

it('batches positioned imports and keeps view coordinates when filtering a card temporarily', async () => {
  const renderNode = vi.fn(() => document.createElement('span'))
  let visible = true
  const d = new Diagram(document.body, { renderNode, filter: () => visible })
  const cards = Array.from({ length: 10 }, (_, i) => d.addNode({ position: { x: i * 120, y: 8 } }))
  await Promise.resolve()
  expect(renderNode).toHaveBeenCalledTimes(10)
  visible = false
  d.render()
  expect(d.positionOf(cards[5])).toBeUndefined()
  visible = true
  d.render()
  expect(d.positionOf(cards[5])).toEqual({ x: 600, y: 8, z: 0 })
  d.resetLayout()
  expect(d.positionOf(cards[5])?.x).toBe(0)
  d.dispose()
})

it('keeps editing opt-in, handles Enter and Escape, and deletes only the selected vertices and their edges', () => {
  const d = new Diagram(document.body)
  const root = d.addNode({ title: 'Start' })
  d.select(root)
  const group = d.getNode(root.uuid)!.group
  expect(key(group, 'Tab')).toBe(false)
  const changed = vi.fn()
  const editor = d.enableEditing({ onChange: changed })
  expect(key(group, 'Tab')).toBe(true)
  const [child] = d.selectedVertices
  expect(child).not.toBe(root)
  expect(child.indeg()).toBe(1)
  const input = () => d.svg.querySelector<HTMLElement>('[role=textbox]')!
  input().textContent = 'New title'
  expect(key(input(), 'Enter')).toBe(true)
  expect(child.title).toBe('New title')
  const childGroup = d.getNode(child.uuid)!.group
  expect(key(childGroup, 'F2')).toBe(true)
  input().textContent = 'Not saved'
  key(input(), 'Escape')
  expect(child.title).toBe('New title')
  expect(document.activeElement).toBe(childGroup)
  const leaf = editor.addChild()!
  const keep = d.addNode()
  const untouched = d.connect(keep, leaf)
  d.selectMany([root, child])
  expect(key(d.getNode(leaf.uuid)!.group, 'Delete')).toBe(true)
  expect(d.graph.vertices).toEqual(new Set([leaf, keep]))
  expect([...d.graph.edges]).toEqual([untouched])
  expect(leaf.indeg()).toBe(1)
  expect(d.selectedVertices.size).toBe(0)
  expect(changed.mock.calls.map(([edit]) => edit.kind)).toEqual(['addChild', 'rename', 'addChild', 'deleteSelection'])
  editor.dispose()
  d.select(leaf)
  expect(key(d.svg, 'Delete')).toBe(false)
  expect(editor.execute('deleteSelection')).toBe(false)
  d.dispose()
})

it('supports typed child factories, custom labels and key bindings, including disabled commands and overrides', () => {
  const d = new Diagram<{ label: string }>(document.body, { nodeTitle: v => v.data!.label })
  const root = d.addNode({ data: { label: 'Root' } })
  const group = d.getNode(root.uuid)!.group
  const remove = vi.fn()
  const editor = d.enableEditing({
    shortcuts: { addChild: 'Ctrl+Enter', deleteSelection: 'Shift+Delete', rename: false },
    addChild: parent => ({ type: 'step', title: 'Stored', data: { label: 'Child of ' + parent.data!.label }, edge: { title: 'Next' } }),
    readTitle: vertex => vertex.data!.label,
    rename: (vertex, value) => { vertex.data!.label = value },
    deleteSelection: remove,
  })
  d.select(root)
  expect(key(group, 'Tab')).toBe(false)
  expect(key(group, 'F2')).toBe(false)
  expect(key(group, 'Enter', { ctrlKey: true })).toBe(true)
  const [child] = d.selectedVertices
  expect(child.type).toBe('step')
  expect(root.getEdgeTo(child)?.title).toBe('Next')
  const input = d.svg.querySelector<HTMLElement>('[role=textbox]')!
  expect(input.textContent).toBe('Child of Root')
  expect(key(input, 'Delete', { shiftKey: true })).toBe(false)
  input.textContent = 'Shown'
  input.blur()
  expect(child.title).toBe('Stored')
  expect(d.getNode(child.uuid)?.group.getAttribute('aria-label')).toBe('Shown')
  expect(key(d.svg, 'Delete')).toBe(false)
  expect(key(d.svg, 'Delete', { shiftKey: true })).toBe(true)
  expect(remove).toHaveBeenCalledWith(new Set([child]))
  expect(d.graph.vertices.size).toBe(2)
  d.enableEditing({ addChild: false, rename: false, deleteSelection: false })
  expect(editor.beginRename(child)).toBe(false)
  expect(key(d.svg, 'Delete')).toBe(false)
  d.dispose()
})

it('does not intercept nested editors, a card input, a port or the rest of the document', () => {
  const d = new Diagram(document.body, {
    renderNode() {
      const card = document.createElement('article')
      card.append(document.createElement('input'))
      return card
    },
    ports: () => [{ direction: 'input' as const, id: 'value' }],
    onConnect: () => {},
  })
  const vertex = d.addNode()
  d.enableEditing()
  const group = d.getNode(vertex.uuid)!.group
  group.querySelector('input')!.click()
  expect(d.selectedVertices.size).toBe(0)
  d.select(vertex)
  const child = d.createSubdiagram(group.querySelector('foreignObject')!.firstElementChild as HTMLElement)
  for (const target of [group.querySelector('input')!, d.getPort(vertex.uuid, 'input', 'value')!, child.svg, document.body]) {
    expect(key(target, 'Delete')).toBe(false)
    expect(key(target, 'Tab')).toBe(false)
  }
  expect(d.graph.vertices.size).toBe(1)
  d.dispose()
})

it('drags a group at the current zoom without rerendering custom cards or changing another view', () => {
  const renderNode = vi.fn(() => document.createElement('article'))
  const d = new Diagram(document.body, {
    renderNode, nodeGroup: () => ({ id: 'one', label: 'Group' }),
    ports: () => [{ direction: 'output' as const, id: 'result' }],
  })
  const a = d.addNode({ position: { x: 8, y: 7, z: 9 } })
  const b = d.addNode({ position: { x: 260, y: 30 } })
  const edge = d.connect(a, b)
  const other = d.createView(document.body, () => true)
  sized(d)
  const camera = d.viewport.viewBox
  const onMove = vi.fn()
  d.enableDragging({ onMove })
  d.selectMany([a, b])
  d.setHighlight({ vertices: [a], edges: [edge] })
  const origin = other.positionOf(a)
  const group = d.getNode(a.uuid)!.group
  const card = group.querySelector('article')
  const pin = d.getPort(a.uuid, 'output', 'result')!
  const before = pin.getAttribute('transform')
  const region = d.svg.querySelector('[data-group] rect')!
  const path = d.getEdgePath(edge.uuid)!
  const previous = path.getAttribute('d')
  renderNode.mockClear()
  pointer(group, 'down', 10, 20)
  pointer(window, 'move', 12, 21)
  pointer(window, 'move', 100, 100, false, 2)
  expect(d.positionOf(a)).toEqual({ x: 8, y: 7, z: 9 })
  pointer(window, 'move', 70, 60)
  pointer(window, 'up', 70, 60)
  group.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
  expect(d.positionOf(a)).toEqual({ x: 38, y: 27, z: 9 })
  expect(d.positionOf(b)).toEqual({ x: 290, y: 50, z: 0 })
  expect(other.positionOf(a)).toEqual(origin)
  expect(a.point).toBeUndefined()
  expect(onMove).toHaveBeenCalledOnce()
  expect(onMove.mock.calls[0][0].get(b)).toEqual(d.positionOf(b))
  expect(renderNode).not.toHaveBeenCalled()
  expect(group.querySelector('article')).toBe(card)
  expect(pin.getAttribute('transform')).not.toBe(before)
  expect(region.getAttribute('x')).toBe('16')
  expect(path.getAttribute('d')).not.toBe(previous)
  expect(d.selectedVertices).toEqual(new Set([a, b]))
  expect(d.viewport.viewBox).toEqual(camera)
  expect(group.hasAttribute('data-highlighted')).toBe(true)
  d.render()
  expect(d.positionOf(a)?.x).toBe(38)
  d.dispose()
})

it('visits shared descendants and cycles once on Ctrl + right-drag and ignores filtered nodes', () => {
  const d = new Diagram(document.body, { filter: v => v.title !== 'Hidden' })
  const [a, b, join, leaf, hidden] = ['A', 'B', 'Join', 'Leaf', 'Hidden'].map((title, x) => d.addNode({ title, position: { x, y: 0 } }))
  d.connect(a, join)
  d.connect(b, join)
  d.connect(join, leaf)
  d.connect(leaf, join)
  d.connect(a, hidden)
  sized(d)
  d.selectMany([a, b])
  const onMove = vi.fn()
  d.enableDragging({ onMove })
  expect(d.branch([a, b])).toEqual(new Set([a, b, join, leaf]))
  const node = d.getNode(b.uuid)!.group
  pointer(node, 'down', 10, 10, true)
  pointer(window, 'move', 50, 30, true)
  pointer(window, 'up', 50, 30, true)
  expect([a, b, join, leaf].map(v => d.positionOf(v)?.x)).toEqual([20, 21, 22, 23])
  expect(d.selectedVertices).toEqual(new Set([a, b]))
  expect(d.positionOf(hidden)).toBeUndefined()
  expect(onMove.mock.calls[0][0].size).toBe(4)
  d.dispose()
})

it('keeps the previous selection and automatic layout after Escape during an edit gesture', () => {
  let x = 25
  const d = new Diagram(document.body, { layout: () => ({ x }) })
  const a = d.addNode(), b = d.addNode(), c = d.addNode()
  sized(d)
  d.enableEditing()
  d.selectMany([a, b])
  const node = d.getNode(c.uuid)!.group
  pointer(node, 'down', 10, 10)
  pointer(window, 'move', 60, 30)
  expect(d.selectedVertices).toEqual(new Set([c]))
  expect(key(node, 'Escape')).toBe(true)
  pointer(window, 'up', 60, 30)
  expect(d.selectedVertices).toEqual(new Set([a, b]))
  expect(d.positionOf(c)?.x).toBe(25)
  x = 70
  d.render()
  expect(d.positionOf(c)?.x).toBe(70)
  key(node, 'Escape')
  expect(d.selectedVertices.size).toBe(0)
  d.dispose()
})

it('cancels moves on Escape, pointer cancellation, blur and teardown and rejects invalid positions atomically', () => {
  const d = new Diagram(document.body)
  const a = d.addNode(), b = d.addNode()
  sized(d)
  const onMove = vi.fn()
  const initial = d.positionOf(a)
  const node = d.getNode(a.uuid)!.group
  const stop = d.enableDragging({ onMove, canMove: v => v !== b })
  d.selectMany([a, b])
  const initialB = d.positionOf(b)
  for (const cancel of [
    () => key(node, 'Escape'), () => pointer(window, 'cancel', 30, 20),
    () => window.dispatchEvent(new Event('blur')), stop,
  ]) {
    pointer(node, 'down', 10, 10)
    pointer(window, 'move', 30, 20)
    expect(d.positionOf(a)).not.toEqual(initial)
    expect(d.positionOf(b)).toEqual(initialB)
    cancel()
    pointer(window, 'up', 30, 20)
    expect(d.positionOf(a)).toEqual(initial)
  }
  const bad = new Map<Vertex, { x: number, y: number }>([[a, { x: 10, y: 10 }], [b, { x: NaN, y: 0 }]])
  expect(() => d.setPositions(bad)).toThrow(/finite/)
  expect(d.positionOf(a)).toEqual(initial)
  expect(onMove).not.toHaveBeenCalled()
  d.dispose()
})
