import { expect, it } from 'vitest'
import { layoutDag } from '../src'

it('places a shared successor after every parent, including skip links and repeated port edges', () => {
  const edges = new Map([
    ['a', ['c', 'd', 'd']],
    ['b', ['d', 'hidden']],
    ['c', ['d']],
  ])
  const bounds = (id: string) => ({ x: 0, y: 0, z: 7, width: id === 'b' ? 200 : 80, height: 40 })
  const nodes = ['d', 'a', 'c', 'b', 'isolated']
  const positions = layoutDag(nodes, id => edges.get(id) ?? [], bounds, { spacingX: 24, spacingY: 16 })
  expect(positions.size).toBe(5)
  expect(positions.get('a')).toEqual({ x: 0, y: -76, z: 7 })
  expect(positions.get('b')).toEqual({ x: 0, y: -20, z: 7 })
  expect(positions.get('isolated')).toEqual({ x: 0, y: 36, z: 7 })
  expect(positions.get('c')!.x).toBe(224)
  expect(positions.get('d')!.x).toBe(328)
  const reversed = layoutDag(nodes, id => edges.get(id) ?? [], bounds, { direction: 'up', spacingY: 16 })
  expect(reversed.get('d')!.y).toBe(-152)
  expect(reversed.get('d')!.x).toBe(-40)
})

it('rejects a cycle without mutating the caller or exhausting the stack on a deep branch', () => {
  const boxes = () => ({ x: 10, y: 0, width: 16, height: 20 })
  expect(() => layoutDag([1, 2, 3], n => [n % 3 + 1], boxes)).toThrow(/acyclic/)
  const nodes = Array.from({ length: 10_000 }, (_, i) => i)
  expect(layoutDag(nodes, n => [n + 1], boxes).get(9999)?.x).toBe(9999 * 104)
})
