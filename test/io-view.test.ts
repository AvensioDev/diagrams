// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { GraphIO, graphML } from '@avensio/graph/io'
import { Diagram, Graph } from '@avensio/diagrams'
import { DiagramIO, diagramImport, type GraphFormat } from '@avensio/diagrams/io'

it('shares a single registry with graph tools, including late registrations and one-way formats', async () => {
  const registry = new GraphIO([graphML])
  const io = new DiagramIO(registry)
  const reader: GraphFormat = {
    id: 'item', name: 'Item', mime: 'text/x-item', extensions: ['item'],
    read(title, out) { out.node({ id: 'v', title, width: 140, height: 66 }) },
  }
  registry.register(reader)
  expect(io.detect('Plan', { fileName: 'a.item' })).toBe(reader)
  const result = await registry.read('Plan', { format: 'item' })
  const { graph, layout } = diagramImport(result)
  expect(graph).toBe(result.graph)
  expect(graph).toBeInstanceOf(Graph)
  const view = new Diagram(document.body, graph, { layout })
  try {
    expect(view.getNode('v')?.box).toMatchObject({ width: 140, height: 66 })
    io.register({ ...reader, id: 'titles', read: undefined, write: ({ nodes }) => nodes[0].title })
    expect(registry.formats).toEqual(io.formats)
    expect((await io.write(view, 'titles')).text).toBe('Plan')
    await expect(io.write(view, 'item')).rejects.toThrow(/export/)
    expect(new DiagramIO().formats).not.toContain(reader)
    expect(new DiagramIO([reader]).formats).toEqual([reader])
  } finally { view.dispose() }
})

it('preserves port IDs across graph-only, diagram and browser file boundaries', async () => {
  const io = new DiagramIO()
  const registry = io.graphIO
  const view = new Diagram(document.body, {
    ports: () => [{ direction: 'output', id: 'next' }, { direction: 'input', id: 'begin' }],
  })
  try {
    const ports = { from: 'next', to: 'begin' }
    const a = view.addNode({ title: 'Source' }), b = view.addNode({ title: 'Target' })
    const edge = view.connect(a, b, { ports })
    const file = await registry.write(view.graph, 'graphml')
    const bytes = new TextEncoder().encode(file.text)
    const result = await io.readFile({ size: bytes.length, arrayBuffer: async () => bytes.buffer })
    const [imported] = result.graph.edges
    expect(imported.ports).toEqual(ports)
    expect(imported.data).toBeUndefined()
    const copy = await registry.read((await io.write(result.graph, 'dot')).text)
    expect([...copy.graph.edges][0].ports).toEqual(ports)
    edge.ports = undefined
    const existing = await registry.read((await io.write(view.graph, 'graphml')).text)
    expect([...existing.graph.edges][0].ports).toEqual(ports)
  } finally { view.dispose() }
})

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
  const [connection] = result.graph.edges
  expect(connection.ports).toEqual({ from: 'return', to: 'accept' })
  expect(copy.point).toEqual({ x: 101, y: -4, z: 7 })
  const restored = new Diagram(document.body, result.graph, { layout: result.layout })
  expect(restored.edgePortsOf(connection)).toEqual({ from: 'return', to: 'accept' })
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

it('supports independent view adapters without changing the registered graph readers', async () => {
  const registry = new GraphIO([])
  const io = new DiagramIO(registry)
  io.register({
    id: 'one', name: 'One card', extensions: ['one'], mime: 'text/x-one',
    async readView(text, out) {
      out.node({ id: 'a', title: text })
      return { nodeStatus: () => ({ label: 'Imported' }) }
    },
  }).register({
    id: 'count', name: 'Count', extensions: ['count'], mime: 'text/x-count',
    writeView: view => String([...view.graph.vertices].filter(v => view.getNode(v.uuid!)).length),
  })
  const raw = await registry.read('Title', { format: 'one' })
  const result = await io.read('Title', { fileName: 'title.one' })
  expect(result.format).toBe(raw.format)
  const view = new Diagram(document.body, result.graph, result)
  try {
    expect(view.svg.querySelector('.av-status text')?.textContent).toBe('Imported')
    expect((await io.write(view, 'count')).text).toBe('1')
    await expect(io.write(view.graph, 'count')).rejects.toThrow(/rendered Diagram/)
  } finally { view.dispose() }
})
