// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { bindNodeDrag, Diagram, perspective, spherePoint, type DiagramPoint } from '../src'
import { projectedLink } from '../src/svg'

it('projects relative to a target, rotates in 3D and rejects invalid cameras or clipped points', () => {
  const point = { x: 100, y: 0, z: 0 }
  const front = perspective({ distance: 100 })
  expect(front({ x: 10, y: 20, z: 50 })).toEqual({ x: 20, y: 40, z: 50, scale: 2 })
  expect(front({ ...point, z: 100 })).toBeUndefined()
  expect(perspective({ yaw: Math.PI / 2 })(point)?.z).toBeCloseTo(-100)
  expect(perspective({ pitch: Math.PI / 2 })({ x: 0, y: 1, z: 0 })?.z).toBeCloseTo(1)
  expect(perspective({ target: point })(point)).toEqual({ x: 0, y: 0, z: 0, scale: 1 })
  expect(() => perspective({ distance: -1 })).toThrow(RangeError)
  expect(() => spherePoint(5, 5)).toThrow(RangeError)
  expect(spherePoint(0, 1)).toEqual({ x: 0, y: 0, z: 0 })
  for (let i = 0; i < 20; i++) {
    const { x, y, z } = spherePoint(i, 20, 200)
    expect(Math.hypot(x, y, z)).toBeCloseTo(200)
  }
})

it('clips straight edges to the card, including a rounded corner and coincident centers', () => {
  const a = { x: 0, y: 0, width: 60, height: 60 }
  expect(projectedLink(a, { ...a, x: 120 }).d).toBe('M 60 30 L 120 30')
  expect(projectedLink(a, { ...a, y: -120 }).d).toBe('M 30 0 L 30 -60')
  expect(projectedLink(a, { ...a, x: 120, y: 120 }).d).toMatch(/^M 56\./)
  expect(projectedLink(a, { ...a }).d).toBe('')
  expect(projectedLink(a, { ...a, x: 30 }).d).toBe('')
})

it('reuses card DOM while orbiting, varies depth and restores 2D coordinates, viewport and selection', () => {
  const renderNode = vi.fn(() => document.createElement('article'))
  const edgeLabel = vi.fn(() => 'Connection')
  const d = new Diagram(document.body, { renderNode, edgeLabel, layout: () => ({ width: 120 }) })
  const a = d.addNode({ title: 'Near', position: { x: 10, y: 5 } })
  const b = d.addNode({ title: 'Far', position: { x: 256, y: 7 } })
  const c = d.addNode({ title: 'Clipped', position: { x: 300, y: 6 } })
  const edge = d.connect(a, b)
  const hidden = d.connect(a, c)
  d.select(b)
  d.enableViewport()
  d.viewport.setViewBox({ minX: 0.125, minY: 3.003, width: 300, height: 240 }, 2)
  const original = d.svg.getAttribute('viewBox')
  const near = d.getNode(a.uuid)!
  const far = d.getNode(b.uuid)!
  const article = near.group.querySelector('article')
  const positions = new Map([
    [a, { x: 120, y: 0, z: 150 }], [b, { x: -120, y: 0, z: -150 }], [c, { x: 0, y: 16, z: 500 }],
  ])
  const orbit = d.enableOrbit({ position: v => positions.get(v)!, distance: 500, inertia: false })
  expect(near.box.width).toBeGreaterThan(far.box.width)
  expect(Number(near.group.style.opacity)).toBeGreaterThan(Number(far.group.style.opacity))
  expect(near.group.previousElementSibling).toBe(far.group)
  expect(d.getNode(c.uuid)?.group.style.display).toBe('none')
  expect(d.getEdgePath(hidden.uuid)?.parentElement?.style.display).toBe('none')
  const path = d.getEdgePath(edge.uuid)!
  const before = path.getAttribute('d')
  renderNode.mockClear()
  edgeLabel.mockClear()
  d.setHighlight({ vertices: [a], edges: [edge] })
  const halo = near.group.querySelector('.av-highlight')!
  expect(halo.getAttribute('x')).toBe('5')
  expect(halo.getAttribute('width')).toBe('130')
  near.group.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))
  expect(far.group.hasAttribute('data-related')).toBe(true)
  expect(path.parentElement?.hasAttribute('data-related')).toBe(true)
  orbit.rotate(Math.PI, 0)
  expect(near.box.width).toBeLessThan(far.box.width)
  expect(path.getAttribute('d')).not.toBe(before)
  expect(near.group.querySelector('article')).toBe(article)
  expect(renderNode).not.toHaveBeenCalled()
  expect(edgeLabel).not.toHaveBeenCalled()
  orbit.center(b)
  expect(far.box.x + far.box.width / 2).toBeCloseTo(0)
  expect(far.box.y + far.box.height / 2).toBeCloseTo(0)
  expect(d.selectedVertices).toEqual(new Set([b]))
  orbit.reset()
  expect(path.getAttribute('d')).toBe(before)
  d.viewport.setViewBox({ minX: 0, minY: 0, width: 40, height: 60 }, -1)
  orbit.dispose()
  expect(d.svg.getAttribute('viewBox')).toBe(original)
  expect(d.viewport.zoomCount).toBe(2)
  expect(d.positionOf(a)).toEqual({ x: 10, y: 5, z: 0 })
  expect(near.group.hasAttribute('transform')).toBe(false)
  expect(near.group.nextElementSibling).toBe(far.group)
  expect(near.group.querySelector('.av-highlight')).toBe(halo)
  expect(path.parentElement?.hasAttribute('data-highlighted')).toBe(true)
  expect(near.group.querySelector('article')).toBe(article)
  expect(d.svg.querySelectorAll('[data-related]')).toHaveLength(0)
  expect(path.style.getPropertyValue('--av-depth-width')).toBe('')
  expect(d.graph.vertices.size).toBe(3)
  d.dispose()
})

it('rotates on left drag, keeps the clicked node centered and cleans up window listeners', () => {
  const d = new Diagram<DiagramPoint>(document.body)
  const a = d.addNode({ data: { x: 10, y: 5, z: 50 } })
  const group = d.getNode(a.uuid)!.group
  const start = vi.fn()
  bindNodeDrag(group, { start, move: vi.fn() })
  const orbit = d.enableOrbit({ position: v => v.data!, inertia: false })
  const before = group.getAttribute('transform')
  group.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))
  expect(group.hasAttribute('data-related')).toBe(true)
  group.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 10, clientY: 10 }))
  window.dispatchEvent(new PointerEvent('pointermove', { clientX: 70, clientY: 30 }))
  window.dispatchEvent(new PointerEvent('pointerup'))
  expect(group.getAttribute('transform')).not.toBe(before)
  expect(start).not.toHaveBeenCalled()
  expect(group.hasAttribute('data-related')).toBe(false)
  group.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
  window.dispatchEvent(new PointerEvent('pointerup'))
  group.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
  const box = d.getNode(a.uuid)!.box
  expect(box.x + box.width / 2).toBeCloseTo(0)
  d.dispose()
  expect(d.svg.hasAttribute('data-orbit')).toBe(false)
  expect(() => orbit.rotate(1, 1)).not.toThrow()
})

it('clears incomplete port gestures and recovers the 2D view if a position callback fails', () => {
  const d = new Diagram(document.body, {
    ports: () => [{ id: 'value', direction: 'output' }], autoConnect: true,
  })
  const v = d.addNode()
  const pin = d.getPort(v.uuid, 'output', 'value')!
  const before = d.svg.getAttribute('viewBox')
  pin.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  expect(pin.getAttribute('aria-pressed')).toBe('true')
  expect(() => d.enableOrbit({ position: () => { throw new Error('Missing world coordinates') } })).toThrow(/world/)
  expect(d.svg.hasAttribute('data-orbit')).toBe(false)
  expect(d.svg.getAttribute('viewBox')).toBe(before)
  expect(pin.getAttribute('aria-pressed')).toBe('false')
  d.dispose()
})
