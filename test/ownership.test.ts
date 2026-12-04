// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { Diagram, Graph, VertexEmitter } from '../src'

it('shares a live graph across nested filters and keeps selection and lifetime local', async () => {
  const view = new Diagram(document.body)
  const { graph } = view
  expect(graph).toBeInstanceOf(Graph)
  const child = view.createSubdiagram(document.body, v => v.title !== 'Outside')
  const nested = child.createSubdiagram(document.body, v => v.title !== 'Hidden')
  expect(child.graph).toBe(graph)
  expect(nested.graph).toBe(graph)
  const [a, b, c] = ['Visible', 'Hidden', 'Outside'].map(title => graph.createVertex(title))
  for (const vertex of [a, b, c]) graph.addVertex(vertex)
  const internal = graph.createEdge(a, b), external = graph.createEdge(b, c)
  await Promise.resolve()
  expect(child.getEdgePath(internal.uuid)).toBeDefined()
  expect(child.getEdgePath(external.uuid)).toBeUndefined()
  expect(nested.getNode(c.uuid)).toBeUndefined()
  expect(nested.getNode(b.uuid)).toBeUndefined()
  child.selectMany([a, b, c])
  expect(child.selectedVertices).toEqual(new Set([a, b]))
  expect(view.selectedVertices.size).toBe(0)
  c.title = 'Newly visible'
  view.render()
  expect(nested.getNode(c.uuid)).toBeDefined()
  expect(child.getEdgePath(external.uuid)).toBeDefined()
  child.dispose()
  expect(graph.listenerCount('vertex:added')).toBe(1)
  view.dispose()
  expect(graph.listenerCount('vertex:added')).toBe(0)
  expect(graph.order()).toBe(3)
})

it('routes menu actions to the exact edge, escapes labels and restores keyboard focus', () => {
  const run = vi.fn()
  const view = new Diagram(document.body, {
    contextMenu: target => target.kind === 'edge'
      ? [{ kind: 'action', label: '<Insert>', handler: () => run(target.edge) }] : [],
  })
  const a = view.graph.createVertex('A'), b = view.graph.createVertex('B')
  view.graph.addVertex(a)
  view.graph.addVertex(b)
  const edge = view.graph.createEdge(a, b)
  view.render()
  const group = view.getEdgePath(edge.uuid)!.parentElement!
  group.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true }))
  const button = document.querySelector<HTMLButtonElement>('.av-context-menu button')!
  expect(document.activeElement).toBe(button)
  expect(button.textContent).toBe('<Insert>')
  expect(button.children).toHaveLength(0)
  button.click()
  expect(run.mock.calls[0][0]).toBe(edge)
  expect(document.querySelector('.av-context-menu')).toBeNull()
  expect(document.activeElement).toBe(group)
  view.dispose()
})

it('switches between per-type HTML cards and default multiline SVG as data changes', () => {
  const emitter = new VertexEmitter<string, HTMLElement>()
  emitter.register({ match: v => v.data === 'approval', render: () => document.createElement('article') })
  const diagram = new Diagram<string>(document.body, { renderNode: emitter, nodeClass: v => v.data ?? '' })
  const vertex = diagram.graph.createVertex('Final\nreview', undefined, 'approval')
  diagram.graph.addVertex(vertex)
  diagram.render()
  const group = diagram.getNode(vertex.uuid)!.group
  expect(group.querySelector('article')).toBeTruthy()
  vertex.data = 'task'
  diagram.updateVertex(vertex)
  expect(group.querySelector('foreignObject')).toBeNull()
  expect(group.querySelectorAll('tspan')).toHaveLength(2)
  expect(group.classList.contains('approval')).toBe(false)
  expect(group.classList.contains('task')).toBe(true)
  diagram.dispose()
})
