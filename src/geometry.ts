import type { DiagramPoint as Point } from './point.js'
import type { ViewBoxLike } from './camera.js'

export type Rect = {
  left: number
  right: number
  top: number
  bottom: number
  width: number
  height: number
}

export function normalizeRect(a: Point, b: Point): Rect {
  const left = Math.min(a.x, b.x)
  const right = Math.max(a.x, b.x)
  const top = Math.min(a.y, b.y)
  const bottom = Math.max(a.y, b.y)
  return {
    left,
    right,
    top,
    bottom,
    width: right - left,
    height: bottom - top
  }
}

export function rectFromBox(box: { x: number, y: number, width: number, height: number }): Rect {
  return {
    left: box.x,
    right: box.x + box.width,
    top: box.y,
    bottom: box.y + box.height,
    width: box.width,
    height: box.height
  }
}

export function rectsIntersect(a: Rect, b: Rect): boolean {
  return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom)
}

export function screenToWorld(svg: SVGSVGElement, point: { x: number, y: number, z?: number }): Point {
  const ctm = svg.getScreenCTM()
  if (!ctm) return { x: point.x, y: point.y, z: point.z ?? 0 }

  const svgPoint = svg.createSVGPoint()
  svgPoint.x = point.x
  svgPoint.y = point.y
  const localPoint = svgPoint.matrixTransform(ctm.inverse())

  return { x: localPoint.x, y: localPoint.y, z: point.z ?? 0 }
}

export function worldToScreen(svg: SVGSVGElement, point: Point): Point {
  const ctm = svg.getScreenCTM()
  if (!ctm) return { x: point.x, y: point.y, z: point.z ?? 0 }

  const svgPoint = svg.createSVGPoint()
  svgPoint.x = point.x
  svgPoint.y = point.y
  const screenPoint = svgPoint.matrixTransform(ctm)

  return { x: screenPoint.x, y: screenPoint.y, z: point.z ?? 0 }
}

export function screenToWorldFromViewBox(point: { x: number, y: number, z?: number }, viewBox: ViewBoxLike, viewport: { width: number, height: number }): Point {
  const scaleX = viewBox.width / viewport.width
  const scaleY = viewBox.height / viewport.height
  return {
    x: viewBox.minX + point.x * scaleX,
    y: viewBox.minY + point.y * scaleY,
    z: point.z ?? 0
  }
}

export function worldToScreenFromViewBox(point: Point, viewBox: ViewBoxLike, viewport: { width: number, height: number }): Point {
  const scaleX = viewport.width / viewBox.width
  const scaleY = viewport.height / viewBox.height
  return {
    x: (point.x - viewBox.minX) * scaleX,
    y: (point.y - viewBox.minY) * scaleY,
    z: point.z ?? 0
  }
}
