import type { DiagramPoint as Point } from './point.js'

export interface ViewBox {
  width: number,
  height: number
}

export interface TransformOptions {
  point: Point,
  from: ViewBox,
  to: ViewBox
}

export function transformPointFromRectToRect(params: TransformOptions): Point {
  const xPrime = (params.point.x / params.from.width) * params.to.width
  const yPrime = (params.point.y / params.from.height) * params.to.height

  return  {
    x: xPrime,
    y: yPrime,
    z: params.point.z
  }
}

const origins = new WeakMap<SVGElement, { x: number, y: number }>()
const gestures = new WeakMap<SVGElement, (event: MouseEvent) => void>()

function pan(svg: SVGElement, axis: 'x' | 'y', value: number) {
  const origin = origins.get(svg) ?? { x: 0, y: 0 }
  const delta = (value - origin[axis]) * (axis === 'x' ? 1 : -1)
  origin[axis] = value
  origins.set(svg, origin)
  for (const rect of svg.querySelectorAll('rect')) rect.setAttribute(axis, String(Number(rect.getAttribute(axis)) + delta))
}
export function panX(svg: SVGElement, value: number) { pan(svg, 'x', value) }
export function panY(svg: SVGElement, value: number) { pan(svg, 'y', value) }
export function moveX(svg: SVGElement, event: InputEvent) { panX(svg, Number((event.target as HTMLInputElement).value)) }
export function moveY(svg: SVGElement, event: InputEvent) { panY(svg, Number((event.target as HTMLInputElement).value)) }

export function startPanning(event: MouseEvent) {
  const target = event.currentTarget instanceof SVGElement ? event.currentTarget : event.target
  if (!(target instanceof SVGElement) || gestures.has(target)) return
  const origin = origins.get(target) ?? { x: 0, y: 0 }
  const x = event.clientX - origin.x, y = event.clientY + origin.y
  const move = (e: MouseEvent) => {
    panX(target, e.clientX - x)
    panY(target, y - e.clientY)
  }
  gestures.set(target, move)
  target.addEventListener('mousemove', move)
}
export function stopPanning(event: MouseEvent) {
  const target = event.currentTarget instanceof SVGElement ? event.currentTarget : event.target
  if (!(target instanceof SVGElement)) return
  const move = gestures.get(target)
  if (move) target.removeEventListener('mousemove', move)
  gestures.delete(target)
}
