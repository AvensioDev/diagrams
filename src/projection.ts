import type { DiagramPoint } from './point.js'

export interface PerspectiveOptions {
  /** Radians around the vertical and horizontal axes. */
  yaw?: number
  pitch?: number
  distance?: number
  target?: DiagramPoint
}

export interface ProjectedPoint extends DiagramPoint {
  scale: number
}

/** Deterministic, roughly even positions on a sphere, in diagram units. */
export function spherePoint(index: number, count: number, radius = 240): DiagramPoint {
  if (!Number.isInteger(index) || !Number.isInteger(count) || index < 0 || index >= count ||
    !Number.isFinite(radius) || radius < 0) throw new RangeError('Invalid sphere position')
  if (count === 1) return { x: 0, y: 0, z: 0 }
  const y = 1 - 2 * (index + 0.5) / count
  const angle = index * Math.PI * (3 - Math.sqrt(5))
  const ring = Math.sqrt(1 - y * y) * radius
  return { x: ring * Math.cos(angle), y: radius * y, z: ring * Math.sin(angle) }
}

/** Build one camera transform per frame. Points on or behind the near plane are clipped. */
export function perspective(options: PerspectiveOptions = {}) {
  const { yaw = 0, pitch = 0, distance = 960, target = { x: 0, y: 0, z: 0 } } = options
  if (distance <= 0 || ![yaw, pitch, distance, target.x, target.y, target.z].every(Number.isFinite)) {
    throw new RangeError('Invalid perspective camera')
  }
  const cy = Math.cos(yaw), sy = Math.sin(yaw)
  const cp = Math.cos(pitch), sp = Math.sin(pitch)
  return (point: DiagramPoint): ProjectedPoint | undefined => {
    const x = point.x - target.x, y = point.y - target.y, z = point.z - target.z
    const rotated = cy * z - sy * x
    const depth = sp * y + cp * rotated
    if (depth >= distance * 0.99 || !Number.isFinite(depth)) return
    const scale = distance / (distance - depth)
    return { x: (cy * x + sy * z) * scale, y: (cp * y - sp * rotated) * scale, z: depth, scale }
  }
}
