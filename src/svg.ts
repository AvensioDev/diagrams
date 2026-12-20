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
    return { d: `M ${right} ${a.y} C ${right + 52} ${a.y}, ${right + 52} ${from.y - 36}, ${a.x} ${from.y - 36} Q ${a.x} ${from.y - 36}, ${a.x} ${from.y}`,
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
  return { d: `M ${a.x} ${a.y} C ${controls}, ${b.x} ${b.y}`, x, y }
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
