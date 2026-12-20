// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { Diagram } from '../src'
import { DiagramIO } from '../src/io'

it('exports the live filtered view separately from graph storage, without resetting selection or zoom', async () => {
  const io = new DiagramIO()
  const diagram = new Diagram<{ path: string }>(document.body)
  const source = diagram.addNode({ title: 'Source', data: { path: 'private/source' } })
  const dest = diagram.addNode({ title: 'Target' })
  const hidden = diagram.addNode({ title: 'Hidden' })
  diagram.connect(source, dest, { title: 'Pair' })
  diagram.connect(dest, hidden)
  const view = diagram.createView(document.body, v => v !== hidden, {
    layout: () => ({ width: 168, height: 75 }),
    edgePorts: () => ({ from: 'return', to: 'accept' }),
  })
  view.setPositions(new Map([[source, { x: 101, y: -4, z: 7 }], [dest, { x: 340, y: -4, z: 8 }]]))
  view.select(source)
  const before = { ...view.viewport.viewBox }
  const file = await io.write(view, 'drawio')
  expect(file.text).not.toContain('private/source')
  expect(file.text).not.toContain('Hidden')
  expect(view.viewport.viewBox).toEqual(before)
  expect(view.getNode(source.uuid)?.group.getAttribute('aria-pressed')).toBe('true')
  expect(source.point).toBeUndefined()
  const result = await io.read(file.text)
  const [copy] = result.graph.vertices
  expect(result.graph.vertices.size).toBe(2)
  expect([...result.graph.edges][0].data?.diagramPorts).toEqual({ from: 'return', to: 'accept' })
  expect(copy.point).toEqual({ x: 101, y: -4, z: 7 })
  const restored = new Diagram(document.body, result.graph, { layout: result.layout })
  expect(restored.getNode(copy.uuid)?.box).toMatchObject({ width: 168, height: 75, x: 101, y: -4 })
  expect((await io.write(view.graph, 'graphml')).text).toContain('Hidden')
  restored.dispose()
  diagram.dispose()
})

it('renders labels as text and leaves a mounted diagram intact on a failed read', async () => {
  const io = new DiagramIO()
  const result = await io.read('digraph { a [label="<img src=x>"]; a -> b }')
  const diagram = new Diagram(document.body, result.graph)
  const node = diagram.getNode('a')!
  expect(node.group.querySelector('img')).toBeNull()
  expect(node.text.textContent).toBe('<img src=x>')
  await expect(io.read('digraph { a -> }')).rejects.toThrow()
  expect(diagram.getNode('a')).toBe(node)
  expect(diagram.graph.edges.size).toBe(1)
  diagram.dispose()
})
