import type { NodeBox } from './svg.js'

const svgns = 'http://www.w3.org/2000/svg'

export interface TitleEditOptions {
  selectAll?: boolean
  commitOnEnter?: boolean
  onCancel?: () => void
}

export function editNodeTitle(svg: SVGSVGElement, box: NodeBox, value: string, onBlur: (value: string) => void, label = 'Node title', options: TitleEditOptions = {}) {
  const foreignObject = document.createElementNS(svgns, 'foreignObject')
  foreignObject.setAttribute('data-av-transient', '')
  const container = document.createElement('div')
  const text = document.createTextNode(value)
  container.append(text)
  container.contentEditable = 'plaintext-only'
  container.tabIndex = 0
  container.setAttribute('role', 'textbox')
  container.setAttribute('aria-label', label)
  container.setAttribute('aria-multiline', 'true')
  container.style.cssText = 'box-sizing: border-box; height: 100%; padding: 4px; overflow: auto; font: 16px/1.3 system-ui, sans-serif; color: #162e40; background: white; white-space: pre-wrap; overflow-wrap: anywhere; outline: 2px solid var(--av-focus, #77269b); outline-offset: -2px'
  foreignObject.setAttribute('x', String(box.x + 8))
  foreignObject.setAttribute('y', String(box.y + 6))
  foreignObject.setAttribute('width', String(box.width - 16))
  foreignObject.setAttribute('height', String(box.height - 12))
  let cancelled = false
  const cancel = () => {
    cancelled = true
    foreignObject.remove()
  }
  container.addEventListener('keydown', event => {
    event.stopPropagation()
    if (event.isComposing) return
    if (options.commitOnEnter && event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      container.blur()
    } else if (options.onCancel && event.key === 'Escape') {
      event.preventDefault()
      cancel()
      options.onCancel()
    }
  })
  container.addEventListener('blur', () => {
    if (cancelled) return
    const value = container.innerText ?? container.textContent ?? ''
    foreignObject.remove()
    onBlur(value)
  }, { once: true })
  foreignObject.append(container)
  svg.append(foreignObject)
  container.focus({ preventScroll: true })
  const range = document.createRange()
  range.selectNodeContents(container)
  if (!options.selectAll) range.collapse(false)
  const selection = window.getSelection()
  selection?.removeAllRanges()
  selection?.addRange(range)
  return cancel
}
