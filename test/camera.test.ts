import { describe, expect, it } from 'vitest'
import { screenToWorld, worldToScreen, zoomAt } from '../src/camera'

describe('camera', () => {
  it('round-trips world/screen coordinates with letterboxing', () => {
    const viewBox = { minX: -100, minY: -50, width: 200, height: 100 }
    const viewport = { width: 300, height: 300 }
    const worldPoint = { x: 0, y: 0, z: 0 }

    const screenPoint = worldToScreen(worldPoint, viewBox, viewport)
    const backToWorld = screenToWorld(screenPoint, viewBox, viewport)

    expect(backToWorld.x).toBeCloseTo(worldPoint.x)
    expect(backToWorld.y).toBeCloseTo(worldPoint.y)
  })

  it('zooms around the cursor position deterministically', () => {
    const viewBox = { minX: 0, minY: 0, width: 100, height: 100 }
    const cursor = { x: 25, y: 25, z: 0 }
    const next = zoomAt(viewBox, cursor, 0.5)

    expect(next.width).toBeCloseTo(50)
    expect(next.height).toBeCloseTo(50)
    expect(next.minX).toBeCloseTo(12.5)
    expect(next.minY).toBeCloseTo(12.5)
  })
})
