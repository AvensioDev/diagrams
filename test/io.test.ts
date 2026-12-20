import { describe, expect, it } from 'vitest'
import { Graph, Vertex } from '../src'
import { DiagramIO, diagramFormats, graphML, type DiagramFormat } from '../src/io'

const io = new DiagramIO()

function example() {
  const graph = new Graph({ uuid: 'Release plan', title: 'R&D <West> "early"' })
  const a = new Vertex({ uuid: '0', title: 'Plan & "confirm"\n<draft>', type: 'plan', point: { x: -12, y: 1.5, z: 7 } })
  const b = new Vertex({ uuid: '1', title: 'Test \\n ✅', point: { x: 23, y: 240, z: -2 } })
  const c = new Vertex({ uuid: 'id with spaces', title: 'Alone', point: { x: 19, y: 0, z: 0 } })
  for (const v of [a, b, c]) graph.addVertex(v)
  const first = graph.createEdge(a, b, 'Wait 2 days\n& check', true, 1.25)
  first.type = 'review'
  first.uuid = '0'
  first.data = { diagramPorts: { from: 'out', to: 'test-in' }, token: 'PRIVATE' }
  a.data = { secret: 'PRIVATE' }
  graph.createEdge(a, b, 'Parallel', true, 2).uuid = 'other link'
  graph.createEdge(b, b, 'Repeat', true).uuid = 'loop'
  graph.createEdge(b, a, 'Team').uuid = 'return'
  graph.createEdge(b, a, 'Related', false).uuid = 'both'
  return graph
}

describe('file exchange', () => {
  it.each(['graphml', 'yworks', 'drawio', 'dot'])('round trips a mixed multigraph via %s', async id => {
    const graph = example()
    const { text } = await io.write(graph, id)
    expect(text).not.toContain('PRIVATE')
    const { graph: copy, format, warnings } = await io.read(text)
    expect(format.id).toBe(id)
    expect(warnings).toEqual([])
    expect(copy).toBeInstanceOf(Graph)
    expect(copy).not.toBe(graph)
    expect(copy.title).toBe(graph.title)
    expect(copy.uuid).toBe(graph.uuid)
    expect(copy.mixed).toBe(true)
    const nodes = (g: Graph) => [...g.vertices].map(({ uuid, title, type, point }) => ({ uuid, title, type, point }))
    expect(nodes(copy)).toEqual(nodes(graph))
    const edges = (g: Graph) => [...g.edges].slice(0, 5).map(e => ({
      id: e.uuid, title: e.title, type: e.type, from: e.from.uuid, to: e.to.uuid,
      weight: e.weight, directed: e.isDirected(), ports: e.data?.diagramPorts,
    }))
    expect(edges(copy)).toEqual(edges(graph))
    // The undirected connection has one file record and two @avensio/graph adjacency entries.
    expect(copy.edges.size).toBe(6)
    expect([...copy.vertices][2].deg()).toBe(0)
    expect((await io.read((await io.write(copy, id)).text)).graph.edges.size).toBe(6)
  })

  it('can read a File, detects by content first and respects explicit overrides', async () => {
    const file = new File(['\uFEFFdigraph { a -> b }'], 'unexpected.xml', { type: 'application/xml' })
    expect((await io.readFile(file)).format.id).toBe('dot')
    await expect(io.readFile(file, { format: 'graphml' })).rejects.toThrow()
    expect(io.detect('unknown', { fileName: 'input.GV' })?.id).toBe('dot')
    expect(io.detect('unknown', { mime: 'text/vnd.graphviz;charset=utf-8' })?.id).toBe('dot')
    expect(io.detect('unknown', { fileName: 'input.xml' })).toBeUndefined()
    expect(io.detect('digraph { n [label="<graphml>"] }')?.id).toBe('dot')
    await expect(io.read('not a diagram')).rejects.toThrow(/unrecognized/i)
    await expect(io.read(' ')).rejects.toThrow(/empty/i)
    await expect(io.read('text', { format: 'absent' })).rejects.toThrow(/unknown/i)
    await expect(io.read('graph {}', { page: -1 })).rejects.toThrow(/page/i)
    await expect(io.readFile(new File([new Uint8Array([0xff])], 'invalid.gv'))).rejects.toThrow()
    await expect(io.read('x'.repeat(8 * 1024 * 1024 + 1))).rejects.toThrow(/8 MiB/)
  })

  it('registers private adapters, resolves forward references and honors their capabilities', async () => {
    const custom: DiagramFormat = {
      id: 'list', name: 'Steps', extensions: ['steps'], mime: 'text/x-steps',
      matches: s => s.startsWith('steps '),
      async read(text, out) {
        const [from, to] = text.slice(6).split(',')
        out.edge({ from, to })
        out.edge({ from, to, id: 'e1' })
        out.node({ id: from })
        out.node({ id: to })
        out.warn('A single warning')
        out.warn('A single warning')
      },
    }
    const local = new DiagramIO([graphML]).register(custom)
    const { graph, warnings } = await local.read('steps first,last')
    expect(warnings).toEqual(['A single warning'])
    expect([...graph.edges].map(e => e.uuid)).toEqual(['e2', 'e1'])
    expect(io.formats).toEqual(diagramFormats)
    expect(io.detect('steps first,last')).toBeUndefined()
    expect(() => local.register(custom)).toThrow(/duplicate/i)
    await expect(local.write(graph, 'list')).rejects.toThrow(/export/)
    const writer = new DiagramIO([{ ...custom, read: undefined, write: source => source.nodes.map(v => v.title).join(',') }])
    expect((await writer.write(graph, 'list')).text).toBe('first,last')
    await expect(writer.read('input', { format: 'list' })).rejects.toThrow(/import/)
  })

  it('rejects invalid IDs, coordinates, weights and endpoints from custom adapters too', async () => {
    const failures: [NonNullable<DiagramFormat['read']>, RegExp][] = [
      [(_, out) => out.node({ id: '' }), /missing/i],
      [(_, out) => { out.node({ id: 'n' }); out.node({ id: 'n' }) }, /duplicate node/i],
      [(_, out) => out.node({ id: 'n', position: { x: Infinity, y: 0 } }), /finite/i],
      [(_, out) => out.node({ id: 'n', height: -2 }), /dimensions/],
      [(_, out) => out.edge({ from: 'n', to: 'm', weight: NaN }), /weight/],
      [(_, out) => out.edge({ from: 'n', to: 'm' }), /endpoint/],
      [(_, out) => { for (let i = 0; i < 2; i++) out.edge({ id: 'e', from: 'n', to: 'm' }) }, /duplicate edge/i],
    ]
    for (const [read, error] of failures) {
      await expect(new DiagramIO([{ ...graphML, read }]).read('test', { format: 'graphml' })).rejects.toThrow(error)
    }
  })
})
