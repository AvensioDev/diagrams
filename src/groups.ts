import { setAttributes, svg, textWidth, type NodeBox } from './svg.js'

/** A visual region around related cards. It has no graph or selection of its own. */
export interface DiagramGroup {
  id: string
  label: string
  className?: string
}

type Region = { group: DiagramGroup, left: number, top: number, right: number, bottom: number }

export class GroupLayer<V> {
  readonly element = svg('g', { class: 'av-groups', 'pointer-events': 'none' })
  readonly boxes = new Map<string, NodeBox>()
  private readonly groups = new Map<string, SVGGElement>()

  constructor(private resolve: (vertex: V) => DiagramGroup | undefined) {}

  draw(nodes: Iterable<{ vertex: V, box: NodeBox, group: SVGGElement }>) {
    const regions = new Map<string, Region>()
    for (const { vertex, box, group: card } of nodes) {
      const group = this.resolve(vertex)
      if (!group) {
        delete card.dataset.nodeGroup
        continue
      }
      card.dataset.nodeGroup = group.id
      const region = regions.get(group.id) ?? { group, left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity }
      region.left = Math.min(region.left, box.x)
      region.top = Math.min(region.top, box.y)
      region.right = Math.max(region.right, box.x + box.width)
      region.bottom = Math.max(region.bottom, box.y + box.height)
      regions.set(group.id, region)
    }
    this.boxes.clear()
    for (const [id, { group, left, top, right, bottom }] of regions) {
      let row = this.groups.get(id)
      if (!row) {
        row = svg('g', { 'data-group': id })
        row.append(svg('rect', { rx: 18 }), svg('text'))
        this.groups.set(id, row)
        this.element.append(row)
      }
      const box = { x: left - 22, y: top - 48, width: Math.max(right - left, textWidth(group.label)) + 44, height: bottom - top + 70 }
      this.boxes.set(id, box)
      setAttributes(row, { class: group.className ?? '', 'aria-label': group.label })
      setAttributes(row.firstElementChild as SVGRectElement, box)
      const title = row.lastElementChild as SVGTextElement
      title.textContent = group.label
      setAttributes(title, { x: left, y: top - 20 })
    }
    for (const [id, group] of this.groups) {
      if (regions.has(id)) continue
      group.remove()
      this.groups.delete(id)
    }
  }
}
