import type { NodeBox } from './svg.js'

const svgns = 'http://www.w3.org/2000/svg'

export function editNodeTitle(svg: SVGSVGElement, box: NodeBox, value: string, onBlur: (value: string) => void, label = 'Node title') {
  const foreignObject = document.createElementNS(svgns, 'foreignObject')
  const container = document.createElement('div')
  const text = document.createTextNode(value)
  container.append(text)
  container.contentEditable = 'plaintext-only'
  container.setAttribute('role', 'textbox')
  container.setAttribute('aria-label', label)
  container.style.cssText = 'font: 16px system-ui; color: #162e40; background: white; white-space: pre-wrap; overflow-wrap: anywhere'
  foreignObject.setAttribute('x', String(box.x + 8))
  foreignObject.setAttribute('y', String(box.y + 6))
  foreignObject.setAttribute('width', String(box.width - 16))
  foreignObject.setAttribute('height', String(box.height - 12))
  container.addEventListener('keydown', event => event.stopPropagation())
  container.addEventListener('blur', () => {
    const value = container.innerText ?? container.textContent ?? ''
    foreignObject.remove()
    onBlur(value)
  }, { once: true })
  foreignObject.append(container)
  svg.append(foreignObject)
  container.focus()
  const range = document.createRange()
  range.setStart(text, text.length)
  range.collapse(true)
  const selection = window.getSelection()
  selection?.removeAllRanges()
  selection?.addRange(range)
}
