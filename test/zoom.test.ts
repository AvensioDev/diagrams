// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { Diagram } from '../src'

function size(svg: SVGSVGElement, width: number, height: number) {
  Object.defineProperties(svg, {
    clientWidth: { configurable: true, value: width },
    clientHeight: { configurable: true, value: height },
  })
}

it('sets absolute magnification around an anchor and keeps it across redraws', () => {
  const view = new Diagram(document.body)
  const camera = view.viewport
  size(view.svg, 600, 300)
  camera.setViewBox({ minX: 0, minY: 0, width: 200, height: 300 })
  expect(camera.zoomFactor).toBe(1) // The viewBox is letterboxed horizontally.
  const changed = vi.fn()
  const unsubscribe = camera.onChange(changed)
  // DOM coordinate getters live on the prototype.
  camera.setZoomFactor(2, new DOMRect(50, 30))
  expect(camera.viewBox).toEqual({ minX: 25, minY: 15, width: 100, height: 150 })
  expect(camera.zoomFactor).toBe(2)
  view.render()
  expect(camera.zoomFactor).toBe(2)
  expect(view.enableViewport()).toBe(camera)
  for (const factor of [0, -1, Infinity, NaN]) camera.setZoomFactor(factor)
  expect(changed).toHaveBeenCalledTimes(1)
  unsubscribe()
  camera.setZoomFactor(1)
  expect(changed).toHaveBeenCalledTimes(1)
  view.fitToContent()
  expect(camera.zoomFactor).toBe(2.5)
  view.dispose()
})

it('isolates wheel zoom in nested SVGs, including filtered views of the same graph', () => {
  const parent = new Diagram(document.body)
  const host = document.createElement('div')
  const container = document.createElementNS('http://www.w3.org/2000/svg', 'foreignObject')
  container.append(host)
  parent.svg.append(container)
  const child = parent.createSubdiagram(host)
  const filtered = parent.createView(host, () => true)
  for (const d of [parent, child, filtered]) {
    size(d.svg, 240, 120)
    d.enableViewport()
  }
  child.enableViewport() // Reconfiguration must not bind duplicate wheel listeners.
  child.svg.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true }))
  expect(child.viewport.zoomFactor).toBeCloseTo(1 / 0.9)
  expect(child.viewport.zoomCount).toBe(-1)
  expect(parent.viewport.zoomFactor).toBe(1)
  expect(parent.viewport.zoomCount).toBe(0)
  expect(filtered.viewport.zoomFactor).toBe(1)
  filtered.viewport.setZoomFactor(3)
  expect(parent.viewport.zoomFactor).toBe(1)
  expect(child.viewport.zoomCount).toBe(-1)
  parent.dispose()
})
