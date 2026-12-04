import { describe, expect, it } from 'vitest'
import { computeEdgePath } from '../src/edges'

describe('edges', () => {
  it('builds a bezier path from node geometry', () => {
    const from = { x: 0, y: 0, width: 100, height: 50 }
    const to = { x: 200, y: 100, width: 100, height: 50 }
    const path = computeEdgePath(from, to)

    expect(path).toBe('M 50 50 Q 250 50, 250 100')
  })

  it('updates the path when node positions change', () => {
    const from = { x: 0, y: 0, width: 100, height: 50 }
    const to = { x: 200, y: 100, width: 100, height: 50 }
    const initial = computeEdgePath(from, to)

    const moved = computeEdgePath(from, { ...to, x: 300 })

    expect(moved).not.toBe(initial)
    expect(moved).toContain('350 100')
  })
})
