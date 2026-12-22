import { setAttributes, svg, type NodeBox } from './svg.js'

export interface NodeStatus {
  /** Plain text for assistive technology and the status label. */
  label: string
  /** Optional fraction in [0, 1]. */
  progress?: number
}

/** Independent status footer for both SVG titles and application cards. */
export function drawStatus(group: SVGGElement, title: string, box: NodeBox, status?: NodeStatus) {
  let footer = group.querySelector<SVGGElement>(':scope > .av-status')
  if (!status) {
    footer?.remove()
    delete group.dataset.status
    return
  }
  if (!footer) {
    footer = svg('g', { class: 'av-status', 'aria-hidden': 'true', 'pointer-events': 'none' })
    footer.append(svg('text'), svg('rect', { rx: 2, height: 4 }))
    group.append(footer)
  }
  const progress = Number.isFinite(status.progress) ? Math.min(1, Math.max(0, status.progress!)) : undefined
  const label = status.label + (progress === undefined ? '' : ' · ' + Math.round(progress * 100) + '%')
  group.dataset.status = status.label
  if (progress === undefined) delete footer.dataset.progress
  else footer.dataset.progress = String(progress)
  group.setAttribute('aria-label', title + ' · ' + label)
  const text = footer.querySelector('text')!
  text.textContent = label
  setAttributes(text, { x: box.x + box.width / 2, y: box.y + box.height - 15 })
  setAttributes(footer.querySelector('rect')!, {
    x: box.x + 10, y: box.y + box.height - 7, width: (box.width - 20) * (progress ?? 0),
  })
}
