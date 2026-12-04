export type NodeGeometry = {
  x: number
  y: number
  width: number
  height: number
}

export function computeEdgePath(from: NodeGeometry, to: NodeGeometry): string {
  const differenceX = from.x - to.x
  const c = {
    x: from.x + from.width / 2 - differenceX,
    y: from.y + from.height
  }
  return `M ${from.x + from.width / 2} ${from.y + from.height} Q ${c.x} ${c.y}, ${to.x + to.width / 2} ${to.y}`
}
