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
  expect(host.querySelectorAll('[data-control]')).toHaveLength(9)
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
  expect(host.querySelectorAll('[data-control]')).toHaveLength(6)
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
