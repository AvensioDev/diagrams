export function exportSvgString(svg: SVGSVGElement, stylesheet?: CSSStyleSheet): string {
  const data = new XMLSerializer().serializeToString(svg)
  if (!stylesheet) return data
  return data.replace('<style/>', `<style>${Array.from(stylesheet.cssRules, rule => rule.cssText).join('\n')}</style>`)
}

function download(url: string, name: string) {
  const link = document.createElement('a')
  link.download = name
  link.href = url
  link.click()
}

function svgUrl(svg: SVGSVGElement) {
  return URL.createObjectURL(new Blob([exportSvgString(svg)], { type: 'image/svg+xml;charset=utf-8' }))
}

export function downloadSVG(svg: SVGSVGElement, fileName: string) {
  const url = svgUrl(svg)
  try { download(url, fileName) } finally { URL.revokeObjectURL(url) }
}

export function downloadPNG(svg: SVGSVGElement, fileName: string) {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const { width, height } = svg.viewBox.baseVal
  canvas.width = Math.max(1, Math.ceil(width))
  canvas.height = Math.max(1, Math.ceil(height))
  const copy = svg.cloneNode(true) as SVGSVGElement
  copy.querySelectorAll('.av-graph-link').forEach(el => el.remove())
  copy.setAttribute('width', String(canvas.width))
  copy.setAttribute('height', String(canvas.height))
  copy.style.width = canvas.width + 'px'
  copy.style.height = canvas.height + 'px'
  const url = svgUrl(copy)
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
