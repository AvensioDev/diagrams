// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { ContextMenu, Diagram, type MenuTarget, type Vertex, type Edge } from '../src'

function mouse(element: EventTarget, name: string, x = 20, y = 30) {
  const event = new MouseEvent(name, { button: 2, clientX: x, clientY: y, bubbles: true, cancelable: true })
  element.dispatchEvent(event)
  return event.defaultPrevented
}

function key(element: Element, key: string, shiftKey = false) {
  const event = new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true })
  element.dispatchEvent(event)
  return event.defaultPrevented
}

const buttons = () => [...document.querySelectorAll<HTMLButtonElement>('.av-context-menu button')]
const names = () => buttons().map(button => button.textContent)

it('suppresses the native menu only inside a live diagram, including absent and empty menus', () => {
  const host = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  document.body.append(host)
  const menu = new ContextMenu()
  menu.addGroupItem('Empty', [])
  for (const contextMenu of [undefined, () => undefined, () => [], () => menu]) {
    const diagram = new Diagram(host, { contextMenu })
    expect(mouse(host, 'contextmenu')).toBe(true)
    expect(key(host, 'ContextMenu')).toBe(true)
    expect(key(host, 'F10', true)).toBe(true)
    expect(mouse(document.body, 'contextmenu')).toBe(false)
    expect(document.querySelector('.av-context-menu')).toBeNull()
    diagram.dispose()
    expect(mouse(host, 'contextmenu')).toBe(false)
  }
  host.remove()
})

it('keeps selection, filters actions on each open and routes keyboard and mouse to the same group', () => {
  const single = vi.fn(() => [{ kind: 'action' as const, label: 'Single', handler: vi.fn() }])
  const groupAction = vi.fn()
  const onSelect = vi.fn(), onSelectionChange = vi.fn()
  const multiple = vi.fn((vertices: ReadonlySet<Vertex>, target: MenuTarget<Vertex, Edge>) => {
    if (target.kind === 'edge') return []
    return [...vertices].every(vertex => vertex.outdeg() > 0)
      ? [{ kind: 'action' as const, label: 'Show successors', handler: () => groupAction(vertices) }]
      : []
  })
  const diagram = new Diagram(document.body, {
    contextMenu: single, selectionContextMenu: multiple, onSelect, onSelectionChange,
  })
  const { graph } = diagram
  const [a, b, c] = ['Start', 'Review', 'End'].map(name => graph.createVertex(name))
  for (const vertex of [a, b, c]) graph.addVertex(vertex)
  const edge = graph.createEdge(a, b)
  graph.createEdge(b, c)
  diagram.arrangeLayered()
  const first = diagram.getNode(a.uuid)!.group
  const second = diagram.getNode(b.uuid)!.group
  diagram.select(a)
  second.dispatchEvent(new MouseEvent('click', { bubbles: true, shiftKey: true }))
  const selected = new Set([a, b])
  expect(diagram.selectedVertices).toEqual(selected)
  expect(mouse(first.firstElementChild!, 'contextmenu')).toBe(true)
  expect(multiple.mock.calls[0]).toEqual([selected, { kind: 'vertex', vertex: a }])
  expect(names()).toEqual(['Show successors'])
  expect(key(buttons()[0], 'Escape')).toBe(true)
  expect(document.activeElement).toBe(first)
  expect(key(second, 'F10', true)).toBe(true)
  expect(names()).toEqual(['Show successors'])
  buttons()[0].click()
  expect(groupAction.mock.calls[0][0]).toEqual(selected)
  expect(document.activeElement).toBe(second)
  expect(mouse(diagram.getEdgePath(edge.uuid)!, 'contextmenu')).toBe(true)
  expect(names()).toEqual([])
  expect(mouse(diagram.svg, 'contextmenu')).toBe(true)
  expect(names()).toEqual(['Show successors'])
  expect(single).not.toHaveBeenCalled()
  expect(onSelect).toHaveBeenCalledTimes(1)
  expect(onSelectionChange).toHaveBeenCalledTimes(2)
  diagram.selectMany([a, c])
  expect(names()).toEqual([])
  key(first, 'ContextMenu')
  expect(names()).toEqual([])
  expect(diagram.selectedVertices).toEqual(new Set([a, c]))
  key(diagram.getNode(c.uuid)!.group, ' ', true)
  expect(diagram.selectedVertices).toEqual(new Set([a]))
  key(first, 'ContextMenu')
  expect(names()).toEqual(['Single'])
  diagram.dispose()
})

it('never offers single-target actions for an unconfigured multiple selection', () => {
  const single = vi.fn(() => [{ kind: 'action' as const, label: 'Edit', handler: vi.fn() }])
  const diagram = new Diagram(document.body, { contextMenu: single })
  const a = diagram.graph.createVertex('A'), b = diagram.graph.createVertex('B')
  diagram.graph.addVertex(a)
  diagram.graph.addVertex(b)
  diagram.render()
  diagram.selectMany([a, b])
  expect(mouse(diagram.getNode(a.uuid)!.group, 'contextmenu')).toBe(true)
  expect(diagram.selectedVertices).toEqual(new Set([a, b]))
  expect(names()).toEqual([])
  expect(single).not.toHaveBeenCalled()
  diagram.dispose()
})

it.each(['press', 'release'])('distinguishes right-click from pan when contextmenu fires on %s', timing => {
  const resolve = vi.fn(() => [{ kind: 'action' as const, label: 'Layout', handler: vi.fn() }])
  const diagram = new Diagram(document.body, { contextMenu: resolve })
  diagram.enableViewport()
  const gesture = (distance: number) => {
    mouse(diagram.svg, 'mousedown')
    if (timing === 'press') expect(mouse(diagram.svg, 'contextmenu')).toBe(true)
    expect(names()).toEqual([])
    mouse(window, 'mousemove', 20 + distance)
    mouse(window, 'mouseup')
    if (timing === 'release') expect(mouse(diagram.svg, 'contextmenu')).toBe(true)
  }
  gesture(40)
  expect(names()).toEqual([])
  expect(resolve).not.toHaveBeenCalled()
  gesture(0)
  expect(names()).toEqual(['Layout'])
  expect(resolve).toHaveBeenCalledTimes(1)
  diagram.dispose()
})

it('keeps menu gestures in the innermost diagram and cancels pending requests on disposal', () => {
  const resolve = vi.fn(() => [{ kind: 'action' as const, label: 'Outer', handler: vi.fn() }])
  const outer = new Diagram(document.body, { contextMenu: resolve })
  const container = document.createElementNS('http://www.w3.org/2000/svg', 'foreignObject')
  outer.svg.append(container)
  const host = document.createElement('div')
  container.append(host)
  const inner = outer.createSubdiagram(host)
  expect(mouse(inner.svg, 'contextmenu')).toBe(true)
  key(inner.svg, 'ContextMenu')
  mouse(outer.svg, 'mousedown')
  mouse(outer.svg, 'contextmenu')
  outer.dispose()
  mouse(window, 'mouseup')
  expect(names()).toEqual([])
  expect(resolve).not.toHaveBeenCalled()
})
