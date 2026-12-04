// @vitest-environment jsdom
import { Graph } from '@avensio/graph'
import { describe, expect, it, vi } from 'vitest'
import { Diagram } from '../src'

describe('Diagram', () => {
  it('passes the graph objects to keyboard and pointer actions and preserves focus on refresh', () => {
    const graph = new Graph()
    const first = graph.createVertex('First\nline')
    const second = graph.createVertex('<em>Second</em>')
    graph.addVertex(first)
    graph.addVertex(second)
    const edge = graph.createEdge(first, second, '2 Tage später')
    const onSelect = vi.fn(), run = vi.fn()
    const diagram = new Diagram(document.body, graph, { onSelect, edgeAction: { label: 'Insert', run } })
    const node = diagram.getNode(first.uuid)!
    const path = diagram.getEdgePath(edge.uuid)!
    expect(path.getAttribute('d')).toMatch(/^M 96 64 C .*96 168$/)
    expect(path.hasAttribute('marker-end')).toBe(true)
    expect(node.text.children).toHaveLength(2)
    expect(diagram.svg.querySelector('em')).toBeNull()
    node.group.focus()
    node.group.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    expect(onSelect.mock.calls[0][0]).toBe(first)
    expect(node.group.getAttribute('aria-pressed')).toBe('true')
    diagram.render()
    expect(document.activeElement).toBe(node.group)
    diagram.svg.querySelector('.av-action')!.dispatchEvent(new MouseEvent('click'))
    expect(run.mock.calls[0][0]).toBe(edge)
    graph.removeEdge(edge)
    graph.removeVertex(first)
    diagram.render()
    expect(diagram.getEdgePath(edge.uuid)).toBeUndefined()
    expect(diagram.getNode(first.uuid)).toBeUndefined()
  })
})
