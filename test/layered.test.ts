import { expect, it } from 'vitest'
import { layoutDag, layoutLayered, type LayeredLayoutOptions } from '../src'

const box = () => ({ x: 25, y: 30, z: 7, width: 100, height: 40 })

it('starts at real inputs, keeps completed joins and ignores only the feedback for ranking', () => {
  const graph = new Map([
    ['end', []],
    ['join', ['left', 'left', 'end']],
    ['right', ['join']],
    ['left', ['join', 'left']],
    ['start', ['left', 'right', 'end', 'hidden']],
    ['isolated', []],
  ])
  const saved = structuredClone(graph)
  const options: LayeredLayoutOptions = { spacingX: 20, spacingY: 16 }
  const positions = layoutLayered(graph.keys(), node => graph.get(node)!.values(), box, options)
  expect(positions.size).toBe(6)
  expect(positions.get('start')!.x).toBe(0)
  expect(positions.get('isolated')!.x).toBe(0)
  expect(positions.get('left')).toEqual({ x: 120, y: -48, z: 7 })
  expect(positions.get('right')).toEqual({ x: 120, y: 8, z: 7 })
  expect(positions.get('join')!.x).toBe(240)
  expect(positions.get('end')!.x).toBe(360)
  expect(layoutLayered(graph.keys(), node => graph.get(node)!, box, options)).toEqual(positions)
  expect(() => layoutDag(graph.keys(), node => graph.get(node)!, box)).toThrow(RangeError)
  expect(graph).toEqual(saved)
})

it.each(['right', 'left', 'up', 'down'] as const)('matches DAG placement for acyclic input going %s', direction => {
  const nodes = [4, 3, 0, 1, 2, 5]
  const children = (n: number) => [[1, 2, 3], [3, 3], [3], [4], [], [4]][n]
  const bounds = (n: number) => ({ ...box(), width: 50 + n * 10, height: 20 + n * 3 })
  const options = { direction, spacingX: 72, spacingY: 52 }
  expect(layoutLayered(nodes, children, bounds, options)).toEqual(layoutDag(nodes, children, bounds, options))
})

it('handles disconnected rootless cycles, self-loops and deep feedback without recursion', () => {
  const circle = [[1], [2], [0], [4], [3], [5]]
  const positions = layoutLayered(circle.keys(), n => circle[n], box)
  expect(Array.from(positions.keys())).toEqual([0, 3, 5, 1, 4, 2])
  expect(positions.get(2)!.x).toBeGreaterThan(positions.get(1)!.x)
  expect(positions.get(1)!.x).toBeGreaterThan(positions.get(0)!.x)
  expect(layoutLayered([], () => [], box).size).toBe(0)
  const nodes = Array.from({ length: 10_000 }, (_, i) => i)
  const deep = layoutLayered(nodes, n => [(n + 1) % nodes.length], box)
  expect(deep.get(9999)!.x).toBe(9999 * 188)
})
