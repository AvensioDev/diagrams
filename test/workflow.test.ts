// @vitest-environment jsdom
import { Graph } from '@avensio/graph'
import { expect, it, vi } from 'vitest'
import { Diagram } from '../src'

it('renders application cards and passes the activated connection to the application', () => {
  const graph = new Graph()
  const steps = ['First', 'Second', 'Third'].map(title => graph.createVertex(title))
  for (const step of steps) graph.addVertex(step)
  graph.createEdge(steps[0], steps[1])
  const second = graph.createEdge(steps[1], steps[2], 'Later')
  const insert = vi.fn()
  const view = new Diagram(document.body, graph, {
    layout: (_, index) => ({ x: index * 300, y: 0, width: 140 }),
    renderNode(vertex) {
      const card = document.createElement('article')
      card.textContent = vertex.title
      return card
    },
    edgeAction: { label: 'Insert', run: insert },
  })
  expect(view.svg.querySelectorAll('foreignObject article')).toHaveLength(3)
  view.svg.querySelectorAll('.av-action')[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
  expect(insert.mock.calls[0][0]).toBe(second)
  steps[1].title = 'Revised'
  view.updateVertex(steps[1])
  expect(view.svg.querySelectorAll('article')[1].textContent).toBe('Revised')
})
