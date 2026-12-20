import type { LayoutDirection } from './layout.js'

export interface NodeBox {
  x: number
  y: number
  width: number
  height: number
}

export type Anchor = Pick<NodeBox, 'x' | 'y'>

export function sideAnchor(box: NodeBox, direction: LayoutDirection, side: 'input' | 'output', fraction = 0.5): Anchor {
  const horizontal = direction === 'right' || direction === 'left'
  const farSide = (direction === 'right' || direction === 'down') === (side === 'output')
  const offset = farSide ? 1 : 0
  return {
    x: box.x + box.width * (horizontal ? offset : fraction),
    y: box.y + box.height * (horizontal ? fraction : offset),
  }
}

export function svg<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number> = {}) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag)
  setAttributes(element, attributes)
  return element
}

export function setAttributes(element: SVGElement, values: Record<string, string | number>) {
  for (const [key, value] of Object.entries(values)) element.setAttribute(key, String(value))
}

// Side-centre anchors keep arrowheads clear of rounded corners.
export function connection(from: NodeBox, to: NodeBox) {
  const a = { x: from.x + from.width / 2, y: from.y + from.height / 2 }
  const b = { x: to.x + to.width / 2, y: to.y + to.height / 2 }
  if (from === to) {
    const right = from.x + from.width
    return { d: `M ${right} ${a.y} C ${right + 62} ${a.y}, ${right + 62} ${from.y - 36}, ${a.x + 18} ${from.y - 36} Q ${a.x} ${from.y - 36}, ${a.x} ${from.y - 18} L ${a.x} ${from.y}`,
      x: right + 26, y: from.y - 18 }
  }
  const dx = b.x - a.x
  const dy = b.y - a.y
  const horizontal = Math.abs(dx) / (from.width + to.width) > Math.abs(dy) / (from.height + to.height)
  if (horizontal) {
    a.x += Math.sign(dx) * from.width / 2
    b.x -= Math.sign(dx) * to.width / 2
  } else {
    a.y += Math.sign(dy) * from.height / 2
    b.y -= Math.sign(dy) * to.height / 2
  }
  const x = (a.x + b.x) / 2
  const y = (a.y + b.y) / 2
  const controls = horizontal ? `${x} ${a.y}, ${x} ${b.y}` : `${a.x} ${y}, ${b.x} ${y}`
  // Give both markers a straight shaft. A steep cubic otherwise curves
  // through one wing of the arrow even though its final tangent is correct.
  if (a.x !== b.x && a.y !== b.y) {
    const lead = (span: number) => Math.sign(span) * Math.min(16, Math.abs(span) / 3)
    const lx = horizontal ? lead(b.x - a.x) : 0
    const ly = horizontal ? 0 : lead(b.y - a.y)
    const d = `M ${a.x} ${a.y} L ${a.x + lx} ${a.y + ly} C ${controls}, ${b.x - lx} ${b.y - ly} L ${b.x} ${b.y}`
    return { d, x, y }
  }
  return { d: `M ${a.x} ${a.y} C ${controls}, ${b.x} ${b.y}`, x, y }
}

/** A straight projected relationship, clipped at both rounded card outlines. */
export function projectedLink(from: NodeBox, to: NodeBox) {
  if (from === to) return connection(from, to)
  const ax = from.x + from.width / 2, ay = from.y + from.height / 2
  const bx = to.x + to.width / 2, by = to.y + to.height / 2
  const dx = bx - ax, dy = by - ay
  const x = (ax + bx) / 2, y = (ay + by) / 2
  const length = Math.hypot(dx, dy)
  if (!length) return { d: '', x, y }
  const ux = Math.abs(dx) / length, uy = Math.abs(dy) / length
  function radius(box: NodeBox) {
    const w = box.width / 2, h = box.height / 2
    const r = Math.min(12, w, h)
    const edge = Math.min(w / ux, h / uy)
    if (ux * edge <= w - r || uy * edge <= h - r) return edge
    const along = (w - r) * ux + (h - r) * uy
    const offset = (h - r) * ux - (w - r) * uy
    return along + Math.sqrt(Math.max(0, r * r - offset * offset))
  }
  const a = radius(from) / length, b = radius(to) / length
  const d = a + b >= 1 ? '' : `M ${ax + dx * a} ${ay + dy * a} L ${bx - dx * b} ${by - dy * b}`
  return { d, x, y }
}

let context: CanvasRenderingContext2D | null
export function textWidth(text: string) {
  if (typeof CanvasRenderingContext2D !== 'undefined') {
    context ??= document.createElement('canvas').getContext('2d')
    if (context) {
      context.font = '600 16px system-ui, sans-serif'
      return context.measureText(text).width
    }
  }
  return Array.from(text).length * 9
}

export function titleLines(title: string, width: number) {
  return title.split(/\r?\n/).flatMap(paragraph => {
    const lines: string[] = []
    let line = ''
    for (const word of paragraph.split(/\s+/)) {
      if (line && textWidth(`${line} ${word}`) > width) {
        lines.push(line)
        line = ''
      }
      if (line) line += ' '
      for (const char of word) {
        if (line && textWidth(line + char) > width) {
          lines.push(line)
          line = ''
        }
        line += char
      }
    }
    return [...lines, line]
  })
}
