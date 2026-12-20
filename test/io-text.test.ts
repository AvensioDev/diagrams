import { describe, expect, it } from 'vitest'
import { DiagramIO } from '../src/io'

const io = new DiagramIO()

describe('Graphviz DOT', () => {
  it('uses the DOT parser for scopes, defaults, isolated nodes, groups, chains and ports', async () => {
    const { graph, warnings } = await io.read(`// a graph
      strict digraph G {
        graph [label="Process"]
        node [type="step"]
        subgraph cluster0 { node [type="special"]; "one step" [label=<<B>Start</B><BR/>here>] }
        "one step":out -> b:in [label="right",weight=3.5]
        b -> { c d } -> z
        isolated
      }`)
    expect(graph.title).toBe('Process')
    expect([...graph.vertices].map(v => v.uuid)).toEqual(['one step', 'b', 'c', 'd', 'z', 'isolated'])
    const [a, b] = graph.vertices
    expect(a).toMatchObject({ title: 'Start\nhere', type: 'special' })
    expect(b.type).toBe('step')
    expect(graph.edges.size).toBe(5)
    expect([...graph.edges][0]).toMatchObject({ weight: 3.5, title: 'right', data: { diagramPorts: { from: 'out', to: 'in' } } })
    expect(warnings.join()).toMatch(/flattened/)
  })

  it('normalizes only the old Java generator form and emits valid undirected DOT', async () => {
    const { graph, warnings } = await io.read('strict graph {\nA -> B [dir=none]\nB -> A [dir=none]\n}\n')
    expect(warnings.join()).toMatch(/Java/)
    const { text } = await io.write(graph, 'dot')
    expect(text).toContain('"A" -- "B"')
    expect(text).not.toContain('->')
    expect(graph.edges.size).toBe(2)
    await expect(io.read('graph { a -> b }')).rejects.toThrow()
  })

  it('preserves quotes, literal backslashes and angle brackets in plain labels', async () => {
    const { graph } = await io.read('digraph { a -> b }')
    const [a] = graph.vertices
    a.title = 'quoted "value" \\n <b>text</b> \\'
    const { text } = await io.write(graph, 'dot')
    const copy = await io.read(text)
    expect([...copy.graph.vertices][0].title).toBe(a.title)
  })
})

describe('PlantUML mind maps', () => {
  it('round trips repeated topics at different levels with deterministic IDs and parent links', async () => {
    const input = '@startmindmap\n* A\n** Same\n*** Child\n** Same\n@endmindmap'
    const { graph } = await io.read(input)
    expect([...graph.edges].map(e => [e.from.uuid, e.to.uuid])).toEqual([['n1', 'n2'], ['n2', 'n3'], ['n1', 'n4']])
    expect((await io.write(graph, 'plantuml')).text).toBe(input)
    expect((await io.read(input.replaceAll('*', '#'))).graph.vertices.size).toBe(4)
    const twoSides = await io.read('@startmindmap\n+ A\n++ B\n--[#red] C\n@endmindmap')
    expect(twoSides.warnings.join()).toContain('side')
    expect([...twoSides.graph.vertices].map(n => n.title)).toEqual(['A', 'B', 'C'])
  })

  it('keeps multiline titles and markup on one escaped line', async () => {
    const { graph } = await io.read('digraph { root }')
    const [root] = graph.vertices
    root.title = 'Root\n!include unsafe\n@endmindmap <img:x> \\n <U+000A> **plain** -- other'
    const { text, warnings } = await io.write(graph, 'plantuml')
    expect(text.split('\n')).toHaveLength(3)
    expect(text).not.toContain('!include')
    expect(text).not.toContain('**plain**')
    expect(warnings.join()).toContain('IDs')
    expect([...(await io.read(text)).graph.vertices][0].title).toBe(root.title)
  })

  it.each(['digraph { a -> b -> a }', 'digraph { a -> c; b -> c }', 'digraph { root; x -> x }',
    'graph { a -- b }', 'digraph { a; b; }'])('rejects graphs that are not rooted trees %#', async text => {
    const { graph } = await io.read(text)
    await expect(io.write(graph, 'plantuml')).rejects.toThrow(/tree/)
  })

  it.each(['* A\n*** B', '* A\n* B', '!include example', '* A\n@endmindmap\n* B', ''])(
    'reports unsupported syntax or missing parents %#', async topic => {
      await expect(io.read(`@startmindmap\n${topic}\n@endmindmap`)).rejects.toThrow()
    })
})

describe('TikZ', () => {
  it('accepts Java node lines under German and English numeric locales', async () => {
    const { graph } = await io.read(String.raw`\documentclass[]{article}
\begin{document}
\begin{tikzpicture}[node distance={15mm}, thick, main/.style = {draw, circle}]
  \node[main] (a-0) at (12,500000,-1,000000) {$Alpha$};
  \node[main] (b-0) at (0.25,4) {$Beta$};
  \draw[->] (a-0) -- (b-0);
\end{tikzpicture}
\end{document}`)
    const [a, b] = graph.vertices
    expect(a).toMatchObject({ title: 'Alpha', point: { x: 12.5, y: -1 } })
    expect(b).toMatchObject({ title: 'Beta', point: { x: 0.25, y: 4 } })
    expect([...graph.edges][0].isDirected()).toBe(true)
  })

  it('escapes TeX, keeps arbitrary IDs out of commands and rejects unsupported instructions', async () => {
    const { graph } = await io.read('graph { "id/1" -- "node 2" }')
    const [a] = graph.vertices, [edge] = graph.edges
    a.title = '110% & \n\\input{file} $x_3$ # ^ ~'
    edge.title = 'First & last'
    const { text } = await io.write(graph, 'tikz')
    expect(text).not.toContain('\\input')
    const copy = await io.read(text)
    expect([...copy.graph.vertices][0]).toMatchObject({ uuid: a.uuid, title: a.title })
    expect([...copy.graph.edges][0]).toMatchObject({ uuid: edge.uuid, title: edge.title, directed: false })
    await expect(io.read('\\begin{tikzpicture}\n\\input{file}\n\\end{tikzpicture}')).rejects.toThrow(/unsupported/i)
  })
})
