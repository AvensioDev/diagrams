import type { DiagramPoint } from './point.js'
import type { NodeBox } from './svg.js'

export type LayoutDirection = 'left' | 'right' | 'up' | 'down'
export type LayoutOptions = { spacingX?: number, spacingY?: number }
export type LayoutNode = { point: DiagramPoint, width: number, height: number, children: LayoutNode[] }

export type HierarchyLayoutOptions<T> =
  | ({ strategy?: 'balanced', direction?: LayoutDirection } & LayoutOptions)
  | { strategy: 'rows', viewportWidth: number }
  | { strategy: 'columns', rootSiblingWidth?: number }
  | { strategy: 'centered', measureWidth?: (node: T) => number }
  | { strategy: 'cyclic' }
  | { strategy: 'radial', ring?: (node: T, index: number, siblings: number) => { radius: number, angle: number } }

export type HierarchyBounds = NodeBox & { z?: number }

/** Data and measurements used by the diagram's hierarchy commands. */
export interface HierarchySource<N> {
  /** Candidate roots in priority order. A node reached from an earlier root is skipped. */
  roots: Iterable<N>
  selected?: N
  viewportWidth: number
  children(node: N): Iterable<N>
  siblings(node: N): Iterable<N>
  bounds(node: N): HierarchyBounds
  measureWidth?(node: N): number
  compareChildren?(a: N, b: N): number
}

/**
 * Calculate descendant positions in diagram units, keeping the root anchored.
 * Children are visited breadth-first in the order supplied. The first path to
 * a node owns its position, including in graphs with shared children or cycles.
 */
export function layoutHierarchy<T>(
  root: T, childrenOf: (node: T) => Iterable<T>, boundsOf: (node: T) => HierarchyBounds,
  options: HierarchyLayoutOptions<T> = {},
): Map<T, DiagramPoint> {
  const order = [root]
  const bounds = new Map([[root, boundsOf(root)]])
  const children = new Map<T, T[]>()
  for (const node of order) {
    const branch: T[] = []
    for (const child of childrenOf(node)) {
      if (bounds.has(child)) continue
      bounds.set(child, boundsOf(child))
      order.push(child)
      branch.push(child)
    }
    children.set(node, branch)
  }

  const positions = new Map<T, DiagramPoint>()
  const size = (node: T) => bounds.get(node)!
  const position = (node: T) => positions.get(node) ?? size(node)
  const branch = (node: T) => children.get(node)!
  const tree = { root, order, size, position, branch, positions }

  switch (options.strategy) {
    case 'rows': layoutRows(tree, options.viewportWidth); break
    case 'columns': layoutColumns(tree, options.rootSiblingWidth); break
    case 'centered': layoutCentered(tree, options.measureWidth); break
    case 'radial': layoutRadial(tree, options.ring); break
    case 'cyclic': layoutCyclic(tree); break
    default: layoutBalanced(tree, options)
  }
  return positions
}

interface Tree<T> {
  root: T
  order: T[]
  size: (node: T) => HierarchyBounds
  position: (node: T) => { x: number, y: number }
  branch: (node: T) => T[]
  positions: Map<T, DiagramPoint>
}

function layoutRows<T>({ root, size, position, branch, positions }: Tree<T>, viewportWidth: number) {
  const origin = size(root)
  const z = origin.z ?? 0
  // Place each row right-to-left. The depth-first cursor also advances for leaves.
  let x = origin.x + origin.width / 2 + viewportWidth / 2
  let y = origin.y + origin.height * 3
  const stack = [root]
  while (stack.length) {
    const node = stack.pop()!
    const row = branch(node)
    if (node !== root) {
      x = position(node).x + row.reduce((sum, child) => sum + size(child).width, 0)
      y += size(node).height
    }
    for (const child of row) {
      x -= size(child).width + 42
      positions.set(child, { x, y, z })
    }
    for (let i = row.length - 1; i >= 0; i--) stack.push(row[i])
  }
}

function layoutColumns<T>({ root, size, position, branch, positions }: Tree<T>, rootSiblingWidth?: number) {
  const origin = size(root)
  const z = origin.z ?? 0
  const columns = [{
    node: root, width: origin.width, count: branch(root).length, nextWidth: rootSiblingWidth,
  }]
  for (const column of columns) {
    const row = branch(column.node)
    const parent = position(column.node)
    const x = parent.x + column.width + 80
    let y = parent.y - column.count * (size(column.node).height + 80) / 2
    const widest = row.reduce((max, child) => Math.max(max, size(child).width), 0)
    for (const child of row) {
      y += size(child).height + 80
      positions.set(child, { x, y, z })
      columns.push({ node: child, width: column.nextWidth ?? widest, count: row.length, nextWidth: widest })
    }
  }
}

function layoutCentered<T>({ order, size, position, branch, positions }: Tree<T>, measureWidth?: (node: T) => number) {
  const measured = measureWidth ?? ((node: T) => size(node).width)
  const widths = new Map(order.map(node => [node, branch(node).reduce((sum, child) => sum + measured(child), 0)]))
  const rowWidth = (node: T) => widths.get(node)! + Math.max(0, branch(node).length - 1) * 40
  for (const node of order) {
    const row = branch(node)
    const parent = position(node)
    let x = parent.x - rowWidth(node) / 2
    for (let i = 0; i < row.length; i++) {
      const child = row[i]
      if (i > 0) {
        x += size(row[i - 1]).width + 40 + rowWidth(child) / 2
        if (branch(child).length > 1) x += widths.get(row[0])! / 2
      }
      positions.set(child, { x, y: parent.y + 160, z: size(child).z ?? 0 })
    }
  }
}

function layoutRadial<T>(
  tree: Tree<T>,
  ring?: (node: T, index: number, siblings: number) => { radius: number, angle: number },
) {
  const { root, size, position, branch, positions } = tree
  if (!ring) {
    const lanes = countLeaves(tree)
    const leaves = lanes.get(root)!
    const anglePerLane = 2 * Math.PI / leaves
    const diameter = tree.order.reduce((max, node) => Math.max(max, Math.hypot(size(node).width, size(node).height)), 0)
    const ringGap = Math.max(200, diameter + 40)
    const firstRadius = Math.max(ringGap, ringGap / (2 * Math.sin(Math.PI / Math.max(2, leaves))))
    const origin = size(root)
    const rings = [{ node: root, angle: 0, radius: firstRadius }]
    for (const { node, angle, radius } of rings) {
      let start = angle - lanes.get(node)! * anglePerLane / 2
      for (const child of branch(node)) {
        const sector = lanes.get(child)! * anglePerLane
        const middle = start + sector / 2
        const box = size(child)
        positions.set(child, {
          x: origin.x + (origin.width - box.width) / 2 + radius * Math.cos(middle),
          y: origin.y + (origin.height - box.height) / 2 + radius * Math.sin(middle),
          z: box.z ?? 0,
        })
        rings.push({ node: child, angle: middle, radius: radius + ringGap })
        start += sector
      }
    }
    return
  }

  const stack = [root]
  while (stack.length) {
    const node = stack.pop()!
    const parent = position(node)
    const row = branch(node)
    row.forEach((child, index) => {
      const { radius, angle } = ring(child, index, row.length)
      positions.set(child, {
        x: parent.x + radius * Math.cos(angle),
        y: parent.y + radius * Math.sin(angle),
        z: size(child).z ?? 0,
      })
    })
    for (let i = row.length - 1; i >= 0; i--) stack.push(row[i])
  }
}

// Keep the historical angular increments and radii of the orderCyclic command.
function layoutCyclic<T>(tree: Tree<T>) {
  const count = tree.branch(tree.root).length
  if (!count) return
  const step = 360 / count
  let radius = 200
  let angle = 0
  layoutRadial(tree, (node, index, siblings) => {
    if (index === 0) angle = 0
    const children = tree.branch(node).length
    radius = children ? radius + children * 40 : 200 + siblings * 20
    const point = { radius, angle }
    angle = (angle + step) % 360
    return point
  })
}

function countLeaves<T>({ order, branch }: Tree<T>) {
  const lanes = new Map<T, number>()
  for (let i = order.length - 1; i >= 0; i--) {
    const node = order[i]
    lanes.set(node, Math.max(1, branch(node).reduce((sum, child) => sum + lanes.get(child)!, 0)))
  }
  return lanes
}

function layoutBalanced<T>(tree: Tree<T>, options: LayoutOptions & { direction?: LayoutDirection }) {
  const { root, order, size, branch, positions } = tree
  const origin = size(root)
  const z = origin.z ?? 0
  const { direction = 'right', spacingX = 80, spacingY = 40 } = options
  const horizontal = direction === 'left' || direction === 'right'
  const lanes = countLeaves(tree)
  const laneSize = order.reduce((max, node) =>
    node === root ? max : Math.max(max, horizontal ? size(node).height : size(node).width), 0)
  const step = laneSize + (horizontal ? spacingY : spacingX)
  const stack = [{ node: root, point: { x: origin.x, y: origin.y, z } }]
  while (stack.length) {
    const { node, point: parent } = stack.pop()!
    if (node !== root) positions.set(node, parent)
    const row = branch(node)
    let lane = lanes.get(node)! / 2
    for (let i = row.length - 1; i >= 0; i--) {
      const child = row[i]
      const count = lanes.get(child)!
      const offset = (lane - count / 2) * step
      lane -= count
      let x = parent.x, y = parent.y
      if (horizontal) {
        x += direction === 'right' ? size(node).width + spacingX : -size(child).width - spacingX
        y += offset
      } else {
        x += offset
        y += direction === 'down' ? size(node).height + spacingY : -size(child).height - spacingY
      }
      stack.push({ node: child, point: { x, y, z } })
    }
  }
}

/** Arrange a tree of positioned cards in one of four directions. */
export function layoutDescendants(root: LayoutNode, direction: LayoutDirection, options: LayoutOptions = {}) {
  return layoutHierarchy(root, node => node.children, node => ({ ...node.point, width: node.width, height: node.height }), { ...options, direction })
}
