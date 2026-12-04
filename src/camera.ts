import type { DiagramPoint as Point } from './point.js'

export type ViewBoxLike = {
  minX: number
  minY: number
  width: number
  height: number
}

export type ViewportSize = {
  width: number
  height: number
}

export function screenToWorld(point: Point, viewBox: ViewBoxLike, viewport: ViewportSize): Point {
  if (!viewBox || !viewBox.width || !viewBox.height || !viewport.width || !viewport.height) {
    return {
      x: point.x,
      y: point.y,
      z: point.z ?? 0
    }
  }
  const scale = Math.min(viewport.width / viewBox.width, viewport.height / viewBox.height)
  const offsetX = (viewport.width - viewBox.width * scale) / 2
  const offsetY = (viewport.height - viewBox.height * scale) / 2
  return {
    x: viewBox.minX + (point.x - offsetX) / scale,
    y: viewBox.minY + (point.y - offsetY) / scale,
    z: point.z ?? 0
  }
}

export function worldToScreen(point: Point, viewBox: ViewBoxLike, viewport: ViewportSize): Point {
  if (!viewBox || !viewBox.width || !viewBox.height || !viewport.width || !viewport.height) {
    return {
      x: point.x,
      y: point.y,
      z: point.z ?? 0
    }
  }
  const scale = Math.min(viewport.width / viewBox.width, viewport.height / viewBox.height)
  const offsetX = (viewport.width - viewBox.width * scale) / 2
  const offsetY = (viewport.height - viewBox.height * scale) / 2
  return {
    x: (point.x - viewBox.minX) * scale + offsetX,
    y: (point.y - viewBox.minY) * scale + offsetY,
    z: point.z ?? 0
  }
}

export function zoomAt(viewBox: ViewBoxLike, cursor: Point, scale: number): ViewBoxLike {
  const nextWidth = viewBox.width * scale
  const nextHeight = viewBox.height * scale
  return {
    minX: cursor.x - (cursor.x - viewBox.minX) * scale,
    minY: cursor.y - (cursor.y - viewBox.minY) * scale,
    width: nextWidth,
    height: nextHeight
  }
}
