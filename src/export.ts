import type { ViewBoxLike } from './camera.js'

/** Keep the SVG artwork, including the actual paths and marker definitions.
 * The editor and its transient controls belong to the live canvas only. */
function standalone(svg: SVGSVGElement, bounds?: ViewBoxLike) {
  const copy = svg.cloneNode(true) as SVGSVGElement
  const view = svg.ownerDocument.defaultView
  if (view && svg.isConnected) {
    // Theme variables can be inherited from outside the SVG. Capture only
    // the variables our stylesheet references, never the page's full CSS.
    const variables = new Set(svg.querySelector('defs style')?.textContent?.match(/--av-[\w-]+/g))
    const selector = '.av-card, .av-title, .av-link, .av-label, .av-arrow, .av-pin, .av-groups > g, .av-status, foreignObject *'
    const targets = copy.querySelectorAll<SVGElement | HTMLElement>(selector)
    svg.querySelectorAll<SVGElement | HTMLElement>(selector).forEach((source, i) => {
      const target = targets[i]
      if (!target.style) return
      const style = view.getComputedStyle(source)
      const properties = source.namespaceURI === 'http://www.w3.org/1999/xhtml' ? cardStyles : variables
      for (const property of properties) {
        const value = style.getPropertyValue(property)
        if (value) target.style.setProperty(property, value)
      }
    })
  }
  copy.querySelectorAll('.av-action, .av-graph-link, .av-preview, .av-port-hint, .av-port-mark, .av-highlight, [data-av-transient]').forEach(element => element.remove())
  for (const element of [copy, ...copy.querySelectorAll('.av-node, [data-edge], .av-port, .av-link')]) {
    for (const key of ['tabindex', 'aria-pressed', 'aria-description', 'data-moving', 'data-rotating', 'data-highlighted', 'data-search-hit', 'data-related', 'data-connection-target']) {
      element.removeAttribute(key)
    }
    if (element.getAttribute('role') === 'button') element.removeAttribute('role')
  }
  copy.classList.remove('av-draggable')
  copy.style.removeProperty('cursor')
  if (bounds) copy.setAttribute('viewBox', [bounds.minX, bounds.minY, bounds.width, bounds.height].join(' '))
  const box = copy.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number)
  if (box && box[2] > 0 && box[3] > 0) {
    copy.setAttribute('width', String(box[2]))
    copy.setAttribute('height', String(box[3]))
  }
  return copy
}

const cardStyles = [
  'display', 'box-sizing', 'width', 'height', 'padding', 'margin', 'gap', 'align-content', 'align-items',
  'justify-content', 'flex-direction', 'grid-template-columns', 'grid-template-rows', 'border-radius',
  'border-top', 'border-right', 'border-bottom', 'border-left', 'background-color', 'color',
  'font-family', 'font-size', 'font-weight', 'font-style', 'line-height', 'white-space', 'text-align',
]

/** Capture graph properties even when the last edit only changed the document title. */
export function serializeDiagram(svg: SVGSVGElement, graph: { uuid: string, title: string }, bounds?: ViewBoxLike) {
  const output = standalone(svg, bounds)
  output.dataset.graphId = graph.uuid
  output.dataset.graphTitle = graph.title
  return new XMLSerializer().serializeToString(output)
}

export function exportSvgString(svg: SVGSVGElement, stylesheet?: CSSStyleSheet): string {
  const output = svg.hasAttribute('data-av-diagram') ? standalone(svg)
    : stylesheet ? svg.cloneNode(true) as SVGSVGElement : svg
  if (stylesheet) {
    const style = output.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'style')
    style.textContent = Array.from(stylesheet.cssRules, rule => rule.cssText).join('\n')
    output.append(style)
  }
  return new XMLSerializer().serializeToString(output)
}

function download(url: string, name: string) {
  const link = document.createElement('a')
  link.download = name
  link.href = url
  link.click()
}

function svgUrl(text: string) {
  return URL.createObjectURL(new Blob([text], { type: 'image/svg+xml;charset=utf-8' }))
}

export function downloadSVG(svg: SVGSVGElement, fileName: string) {
  downloadSvgText(exportSvgString(svg), fileName)
}

export function downloadSvgText(text: string, fileName: string) {
  const url = svgUrl(text)
  try { download(url, fileName) } finally { URL.revokeObjectURL(url) }
}

export function downloadPNG(svg: SVGSVGElement, fileName: string) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const { width, height } = svg.viewBox.baseVal
  canvas.width = Math.max(1, Math.ceil(width))
  canvas.height = Math.max(1, Math.ceil(height))
  const copy = svg.hasAttribute('data-av-diagram') ? standalone(svg) : svg.cloneNode(true) as SVGSVGElement
  copy.querySelectorAll('.av-graph-link').forEach(el => el.remove())
  copy.setAttribute('width', String(canvas.width))
  copy.setAttribute('height', String(canvas.height))
  copy.style.width = canvas.width + 'px'
  copy.style.height = canvas.height + 'px'
  const url = svgUrl(new XMLSerializer().serializeToString(copy))
  const image = new Image()
  image.onload = () => {
    try {
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
      download(canvas.toDataURL(), fileName)
    } finally { URL.revokeObjectURL(url) }
  }
  image.onerror = () => URL.revokeObjectURL(url)
  image.src = url
}
