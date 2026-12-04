import { describe, expect, it } from 'vitest'
import { normalizeRect, screenToWorldFromViewBox, worldToScreenFromViewBox } from '../src/geometry'

describe('geometry', () => {
  it('normalizes rectangles across all quadrants', () => {
    const rectA = normalizeRect({ x: 10, y: 10, z: 0 }, { x: 40, y: 50, z: 0 })
    expect(rectA).toMatchObject({ left: 10, top: 10, right: 40, bottom: 50, width: 30, height: 40 })

    const rectB = normalizeRect({ x: 40, y: 50, z: 0 }, { x: 10, y: 10, z: 0 })
    expect(rectB).toMatchObject({ left: 10, top: 10, right: 40, bottom: 50, width: 30, height: 40 })

    const rectC = normalizeRect({ x: 40, y: 10, z: 0 }, { x: 10, y: 50, z: 0 })
    expect(rectC).toMatchObject({ left: 10, top: 10, right: 40, bottom: 50, width: 30, height: 40 })

    const rectD = normalizeRect({ x: 10, y: 50, z: 0 }, { x: 40, y: 10, z: 0 })
    expect(rectD).toMatchObject({ left: 10, top: 10, right: 40, bottom: 50, width: 30, height: 40 })
  })

  it('round-trips screen/world conversion via viewBox', () => {
    const viewBox = { minX: -200, minY: -100, width: 800, height: 400 }
    const viewport = { width: 1600, height: 800 }
    const screenPoint = { x: 320, y: 200, z: 0 }

    const worldPoint = screenToWorldFromViewBox(screenPoint, viewBox, viewport)
    const backToScreen = worldToScreenFromViewBox(worldPoint, viewBox, viewport)

    expect(backToScreen.x).toBeCloseTo(screenPoint.x)
    expect(backToScreen.y).toBeCloseTo(screenPoint.y)
  })
})
