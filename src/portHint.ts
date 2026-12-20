import type { LayoutDirection } from './layout.js'
import { svg, textWidth, titleLines, type Anchor } from './svg.js'
import type { DiagramViewport } from './viewport.js'

function measure(message: string, availableWidth: number, availableHeight: number) {
  const lines = titleLines(message, Math.max(40, Math.min(300, availableWidth - 20)))
  const width = Math.max(...lines.map(textWidth)) + 20
  const height = 20 * lines.length + 12
  const scale = Math.min(1, availableWidth / width, availableHeight / height)
  return { lines, width, height, scale }
}

/** Place the message in screen pixels and leave the inspected pin visible. */
export function drawPortHint(
  hint: SVGGElement, viewport: DiagramViewport, anchor: Anchor, direction: LayoutDirection,
  input: boolean, message: string,
) {
  const box = viewport.viewBox
  const zoom = viewport.zoomFactor
  const x = (anchor.x - box.minX) * zoom
  const y = (anchor.y - box.minY) * zoom
  const width = box.width * zoom
  const height = box.height * zoom
  const gap = 12 * zoom + 4
  const horizontal = direction === 'left' || direction === 'right'
  const insideRight = input === (direction === 'right')
  const insideSpace = (insideRight ? width - x : x) - gap
  const right = horizontal && insideSpace >= 180 ? insideRight : x < width / 2
  const below = y < height / 2
  const side = measure(message, (right ? width - x : x) - gap - 4, height - 8)
  const stacked = measure(message, width - 8, (below ? height - y : y) - gap - 4)
  const beside = side.scale > stacked.scale || (horizontal && side.scale === stacked.scale)
  const size = beside ? side : stacked
  if (size.scale <= 0 || x < 0 || x > width || y < 0 || y > height) {
    hint.replaceChildren()
    return
  }

  const w = size.width * size.scale
  const h = size.height * size.scale
  let left = x - w / 2
  let top = y - h / 2
  if (beside) left = right ? x + gap : x - gap - w
  else top = below ? y + gap : y - gap - h
  const tx = box.minX + Math.max(4, Math.min(left, width - w - 4)) / zoom
  const ty = box.minY + Math.max(4, Math.min(top, height - h - 4)) / zoom
  hint.setAttribute('transform', `translate(${tx} ${ty}) scale(${size.scale / zoom})`)
  // Keep the live region intact when only the camera moved.
  const lines = size.lines.map((line, index) => index ? ' ' + line : line)
  if (hint.childElementCount === lines.length + 1 &&
      lines.every((line, index) => hint.children[index + 1].textContent === line)) return
  hint.replaceChildren(svg('rect', { width: size.width, height: size.height, rx: 6 }))
  lines.forEach((line, index) => {
    const text = svg('text', { x: 10, y: 16 + index * 20 })
    text.textContent = line
    hint.append(text)
  })
}
