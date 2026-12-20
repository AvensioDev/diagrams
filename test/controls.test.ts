// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { Diagram } from '../src'

it('keeps controls outside the viewport and mounts default buttons, slots and action overrides', () => {
  const host = document.createElement('div')
  document.body.append(host)
  const d = new Diagram(host)
  d.addNode({ title: 'Start' })
  d.render()
  Object.defineProperties(d.svg, { clientWidth: { value: 800 }, clientHeight: { value: 400 } })
  d.enableViewport()
  const initial = d.viewport.viewBox
  const custom = document.createElement('button')
  custom.textContent = 'New step'
  const copy = vi.fn()
  const control = (id: string) => host.querySelector<HTMLButtonElement>('[data-control=' + id + ']')!
  const stop = d.mountControls({
    slots: { topLeft: custom, topRight: defaults => defaults, bottomLeft: false },
    labels: { fit: 'Fit all steps' }, actions: { copy },
  })
  expect(host.querySelectorAll('[data-control]')).toHaveLength(12)
  expect(d.svg.querySelector('.av-controls')).toBeNull()
  expect(host.querySelector('[data-corner=topLeft] button')).toBe(custom)
  expect(control('fit').getAttribute('aria-label')).toBe('Fit all steps')
  control('copy').click()
  expect(copy).toHaveBeenCalledOnce()
  control('right').click()
  expect(d.viewport.viewBox.minX).toBeGreaterThan(initial.minX)
  control('zoomIn').click()
  expect(d.viewport.viewBox.width).toBeLessThan(initial.width)
  control('reset').click()
  expect(d.viewport.viewBox).toEqual(initial)
  stop()
  expect(host.style.position).toBe('')
  d.mountControls({ slots: { topRight: false }, actions: { up: false } })
  expect(host.querySelectorAll('[data-control]')).toHaveLength(8)
  d.mountControls()
  stop()
  expect(host.style.position).toBe('relative')
  expect(host.querySelectorAll('.av-controls')).toHaveLength(1)
  d.dispose()
  expect(host.children).toHaveLength(0)
  host.remove()
})

it('renders a named, text-only legend instead of buttons in its own corner', () => {
  const host = document.createElement('div')
  const d = new Diagram(host)
  d.mountControls({ slots: {
    bottomRight: { label: 'Paths', legend: [
      { label: 'Skip', line: 'dashed', color: 'var(--skip)' },
      { label: '<b>Target</b>', line: 'dotted' },
      { label: 'Input', symbol: 'diamond', color: 'red' },
    ] },
    topLeft: { legend: [] },
  } })
  const corner = host.querySelector('[data-corner=bottomRight]')!
  const items = corner.querySelectorAll('ul[aria-label=Paths] > li')
  expect(Array.from(items, item => item.textContent)).toEqual(['Skip', '<b>Target</b>', 'Input'])
  expect(corner.querySelector('button, b')).toBeNull()
  expect(corner.querySelectorAll('[aria-hidden=true]')).toHaveLength(3)
  expect(items[0].querySelector('span')!.style.color).toBe('var(--skip)')
  expect(items[1].querySelector('span')!.style.borderTopStyle).toBe('dotted')
  expect(items[2].querySelector('span')!.dataset.symbol).toBe('diamond')
  expect(host.querySelector('[data-corner=topLeft]')).toBeNull()
  expect(d.svg.querySelector('.av-legend')).toBeNull()
  d.mountControls()
  expect(host.querySelector('.av-legend')).toBeNull()
  d.dispose()
})

it('searches visible nodes and links independently of selection and permanent highlights', () => {
  const host = document.createElement('div')
  document.body.append(host)
  const d = new Diagram(host)
  const a = d.addNode({ title: 'Entry' })
  const b = d.addNode({ title: 'Exit' })
  const edge = d.connect(a, b, { title: 'Payload' })
  d.render()
  d.setHighlight({ vertices: [a.uuid] })
  d.mountControls({ searchLabel: (_, id) => id === b.uuid ? 'Tür' : '' })
  const button = host.querySelector<HTMLButtonElement>('[data-control=search]')!
  const find = (q: string) => {
    button.click()
    const input = host.querySelector('input')!
    expect(document.activeElement).toBe(input)
    input.value = q
    input.dispatchEvent(new Event('input'))
    return input
  }
  const input = find('PAYLOAD exit')
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
  expect(d.getEdgePath(edge.uuid)!.hasAttribute('data-search-hit')).toBe(true)
  expect(d.selectedVertices.size).toBe(0)
  find('tür').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
  expect(d.selectedVertices.has(b)).toBe(true)
  expect(d.getNode(a.uuid)!.group.hasAttribute('data-highlighted')).toBe(true)
  const empty = find('missing')
  expect(host.querySelector('.av-control-panel [role=status]')!.textContent).toBe('No matches')
  empty.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  expect(document.activeElement).toBe(button)
  d.dispose()
  host.remove()
})

it('previews layers for batched links across both cameras and restores manual positions', () => {
  const host = document.createElement('div')
  const d = new Diagram(host)
  const a = d.addNode({ title: 'A' }), b = d.addNode({ title: 'B' })
  d.render()
  d.setPositions(new Map([[a, { x: 43, y: -16 }]]))
  const original = d.positionOf(a)
  d.mountControls({ tools: 'topRight', extraEdges: () => [{ id: 'outside', source: a.uuid, target: b.uuid }] })
  function arrange(i: number) {
    host.querySelector<HTMLButtonElement>('[data-control=hierarchy]')!.click()
    host.querySelectorAll<HTMLButtonElement>('[data-panel=hierarchy] button')[i].click()
  }
  arrange(0)
  expect(d.positionOf(a)!.x).toBeLessThan(d.positionOf(b)!.x)
  const orbit = d.enableOrbit()
  arrange(3)
  expect(d.positionOf(a)!.y).toBeGreaterThan(d.positionOf(b)!.y)
  orbit.dispose()
  arrange(4)
  expect(d.positionOf(a)).toEqual(original)
  expect(d.graph.size()).toBe(0)
  d.dispose()
})
