import { describe, expect, it } from 'vitest'
import { layoutDescendants, layoutHierarchy, type HierarchyLayoutOptions, type LayoutNode } from '../src/layout'

function createNode(point: { x: number, y: number }, width = 100, height = 50): LayoutNode {
  return {
    point: { x: point.x, y: point.y, z: 0 },
    width,
    height,
    children: []
  }
}

describe('layout', () => {
  it('lays out children to the right deterministically', () => {
    const root = createNode({ x: 0, y: 0 })
    const childA = createNode({ x: 0, y: 0 }, 80, 40)
    const childB = createNode({ x: 0, y: 0 }, 80, 40)
    root.children = [childA, childB]

    const positions = layoutDescendants(root, 'right', { spacingX: 20, spacingY: 10 })
    const posA = positions.get(childA)!
    const posB = positions.get(childB)!

    expect(posA.x).toBe(120)
    expect(posB.x).toBe(120)
    expect(posA.y).toBe(-25)
    expect(posB.y).toBe(25)
  })

  it('lays out children to the left deterministically', () => {
    const root = createNode({ x: 0, y: 0 })
    const childA = createNode({ x: 0, y: 0 }, 80, 40)
    const childB = createNode({ x: 0, y: 0 }, 80, 40)
    root.children = [childA, childB]

    const positions = layoutDescendants(root, 'left', { spacingX: 20, spacingY: 10 })
    const posA = positions.get(childA)!
    const posB = positions.get(childB)!

    expect(posA.x).toBe(-100)
    expect(posB.x).toBe(-100)
    expect(posA.y).toBe(-25)
    expect(posB.y).toBe(25)
  })

  it('lays out children above and below deterministically', () => {
    const root = createNode({ x: 0, y: 0 })
    const childA = createNode({ x: 0, y: 0 }, 80, 40)
    const childB = createNode({ x: 0, y: 0 }, 80, 40)
    root.children = [childA, childB]

    const downPositions = layoutDescendants(root, 'down', { spacingX: 20, spacingY: 10 })
    const downA = downPositions.get(childA)!
    const downB = downPositions.get(childB)!

    expect(downA.y).toBe(60)
    expect(downB.y).toBe(60)
    expect(downA.x).toBe(-50)
    expect(downB.x).toBe(50)

    const upPositions = layoutDescendants(root, 'up', { spacingX: 20, spacingY: 10 })
    const upA = upPositions.get(childA)!
    const upB = upPositions.get(childB)!

    expect(upA.y).toBe(-50)
    expect(upB.y).toBe(-50)
    expect(upA.x).toBe(-50)
    expect(upB.x).toBe(50)
  })
})

it('reserves separate lanes for wide grandchildren in adjacent branches', () => {
  const root = createNode({ x: 0, y: 0 })
  const a = createNode(root.point), b = createNode(root.point)
  const wide = createNode(root.point, 320), small = createNode(root.point, 50)
  root.children = [a, b]
  a.children = [wide]
  b.children = [small]
  const positions = layoutDescendants(root, 'down')
  expect(positions.get(wide)!.x + wide.width).toBeLessThan(positions.get(small)!.x)
})

it('lays out a deep cyclic graph without recursion and visits each node only once', () => {
  const count = 15_000
  const root = createNode({ x: 0, y: 0 })
  let last = root
  for (let i = 1; i < count; i++) {
    const next = createNode(root.point)
    last.children.push(next)
    last = next
  }
  last.children.push(root)
  const positions = layoutDescendants(root, 'right')
  expect(positions.size).toBe(count - 1)
  expect(positions.get(last)!.x).toBe((count - 1) * 180)
})

it('reproduces row, column, centered and radial positions with unequal card sizes', () => {
  const root = createNode({ x: 10, y: 20 }, 100, 60)
  root.point.z = 2
  const a = createNode(root.point, 80, 40), b = createNode(root.point, 140, 70)
  const a1 = createNode(root.point, 45, 35)
  const b1 = createNode(root.point, 65), b2 = createNode(root.point, 95)
  root.children = [a, b]
  a.children = [a1]
  b.children = [b1, b2]
  const arrange = (options: HierarchyLayoutOptions<LayoutNode>) =>
    layoutHierarchy(root, node => node.children, node => ({ ...node.point, width: node.width, height: node.height }), options)
  const rows = arrange({ strategy: 'rows', viewportWidth: 800 })
  expect(rows.get(a)).toEqual({ x: 338, y: 200, z: 2 })
  expect(rows.get(b1)).toEqual({ x: 209, y: 345, z: 2 })
  const columns = arrange({ strategy: 'columns', rootSiblingWidth: 210 })
  expect(columns.get(a)).toEqual({ x: 190, y: 0, z: 2 })
  expect(columns.get(a1)).toEqual({ x: 480, y: -5, z: 2 })
  expect(arrange({ strategy: 'columns' }).get(a1)!.x).toBe(410)
  const centered = arrange({ strategy: 'centered' })
  expect(centered.get(a1)).toEqual({ x: -142.5, y: 340, z: 0 })
  expect(centered.get(b)).toEqual({ x: 122.5, y: 180, z: 0 })
  expect(arrange({ strategy: 'centered', measureWidth: () => 10 }).get(a)!.x).toBe(-20)
  const radial = arrange({ strategy: 'radial' })
  expect(radial.get(a1)!.y + a1.height).toBeLessThan(radial.get(a)!.y)
  expect(radial.get(a)!.y + a.height).toBeLessThan(root.point.y)
  expect(radial.get(b)!.y).toBeGreaterThan(root.point.y + root.height)
  expect(radial.get(b2)!.x + b2.width).toBeLessThan(radial.get(b1)!.x)
  expect(arrange({ strategy: 'radial', ring: () => ({ radius: 5, angle: 0 }) }).get(a1)!.x).toBe(20)
})
