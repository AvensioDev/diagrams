import type { AGraph, GraphEvents, IEdge, IVertex } from '@avensio/graph'
import { connection, setAttributes, svg, textWidth, titleLines, type NodeBox } from './svg.js'
import stylesheet from './style.css?inline'

export { Edge, Graph, Vertex } from '@avensio/graph'
export type { IEdge, IVertex } from '@avensio/graph'
export type { NodeBox } from './svg.js'

export interface DiagramOptions<V extends IVertex<unknown>, E extends IEdge<unknown>> {
  layout?: (vertex: V, index: number) => Partial<NodeBox>
  nodeTitle?: (vertex: V) => string
  renderNode?: (vertex: V) => HTMLElement
  onSelect?: (vertex: V) => void
  edgeLabel?: (edge: E) => string
  directed?: (edge: E) => boolean
  edgeAction?: { label: string, run: (edge: E) => void }
  autoFit?: boolean
}

export interface DiagramNode {
  group: SVGGElement
  rect: SVGRectElement
  text: SVGTextElement
  box: NodeBox
}

function activate(group: SVGGElement, run: () => void) {
  setAttributes(group, { role: 'button', tabindex: 0 })
  group.addEventListener('click', run)
  group.addEventListener('keydown', event => {
    if (event.target !== group || (event.key !== 'Enter' && event.key !== ' ')) return
    event.preventDefault()
    event.stopPropagation()
    run()
  })
}

type NodeView<V> = DiagramNode & { vertex: V, index: number, card?: SVGForeignObjectElement }
type EdgeView<E> = { edge: E, group: SVGGElement, path: SVGPathElement, label: SVGTextElement, action?: SVGGElement }

/** A keyed SVG view over a graph. Call render after changing graph data or layout. */
export class Diagram<V extends IVertex<unknown>, E extends IEdge<unknown>> {
  readonly svg: SVGSVGElement
  readonly edgesGroup = svg('g', { class: 'av-edges' })
  readonly style = svg('style')
  private readonly nodesGroup = svg('g', { class: 'av-nodes' })
  private readonly nodes = new Map<string, NodeView<V>>()
  private readonly edges = new Map<string, EdgeView<E>>()
  private readonly markerId = 'av-arrow-' + crypto.randomUUID()
  private selected?: string

  constructor(
    host: HTMLElement | SVGSVGElement,
    private graph: Pick<AGraph<unknown, V, E, GraphEvents<unknown>>, 'vertices' | 'edges'>,
    private options: DiagramOptions<V, E> = {},
  ) {
    this.svg = host instanceof SVGSVGElement ? host : svg('svg')
    this.svg.classList.add('av-diagram')
    this.style.textContent = stylesheet
    const marker = svg('marker', { id: this.markerId, viewBox: '0 0 10 10', refX: 10, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' })
    marker.append(svg('path', { class: 'av-arrow', d: 'M0 0 L10 5 L0 10 Z' }))
    const defs = svg('defs')
    defs.append(this.style, marker)
    this.svg.append(defs, this.edgesGroup, this.nodesGroup)
    if (host !== this.svg) host.append(this.svg)
    this.render()
  }

  getNode(id: string): DiagramNode | undefined { return this.nodes.get(id) }
  getEdgePath(id: string) { return this.edges.get(id)?.path }

  select(vertex: V | null) {
    if (this.selected) this.nodes.get(this.selected)?.group.setAttribute('aria-pressed', 'false')
    this.selected = vertex?.uuid
    if (vertex?.uuid) {
      this.nodes.get(vertex.uuid)?.group.setAttribute('aria-pressed', 'true')
      this.options.onSelect?.(vertex)
    }
  }

  render() {
    const liveNodes = new Set<string>()
    let nextY = 0
    let index = 0
    for (const vertex of this.graph.vertices) {
      const id = vertex.uuid
      if (!id) throw new Error('Diagram vertices require a uuid')
      liveNodes.add(id)
      let view = this.nodes.get(id)
      if (!view) {
        const group = svg('g', { class: 'av-node', 'data-vertex': id, 'aria-pressed': 'false' })
        const rect = svg('rect', { class: 'av-card', rx: 12 })
        const text = svg('text', { class: 'av-title' })
        group.append(rect, text)
        this.nodesGroup.append(group)
        view = { vertex, group, rect, text, box: { x: 0, y: 0, width: 0, height: 0 }, index }
        this.nodes.set(id, view)
        activate(group, () => this.select(this.nodes.get(id)!.vertex))
      }
      view.vertex = vertex
      view.index = index++
      this.drawNode(view, nextY)
      nextY = view.box.y + view.box.height + 104
    }
    for (const [id, view] of this.nodes) {
      if (liveNodes.has(id)) continue
      view.group.remove()
      this.nodes.delete(id)
      if (this.selected === id) this.selected = undefined
    }
    const liveEdges = new Set<string>()
    for (const edge of this.graph.edges) {
      if (!edge.uuid) throw new Error('Diagram edges require a uuid')
      if (!this.nodes.has(edge.from.uuid!) || !this.nodes.has(edge.to.uuid!)) continue
      liveEdges.add(edge.uuid)
      let view = this.edges.get(edge.uuid)
      if (!view) {
        const group = svg('g', { 'data-edge': edge.uuid })
        const path = svg('path', { class: 'av-link' })
        const label = svg('text', { class: 'av-label' })
        group.append(path, label)
        view = { edge, group, path, label }
        if (this.options.edgeAction) {
          const action = svg('g', { class: 'av-action', 'aria-label': this.options.edgeAction.label })
          const hint = svg('title')
          hint.textContent = this.options.edgeAction.label
          const plus = svg('text')
          plus.textContent = '+'
          action.append(hint, svg('circle', { r: 13 }), plus)
          group.append(action)
          const id = edge.uuid
          activate(action, () => this.options.edgeAction!.run(this.edges.get(id)!.edge))
          view.action = action
        }
        this.edges.set(edge.uuid, view)
        this.edgesGroup.append(group)
      }
      view.edge = edge
      this.drawEdge(view)
    }
    for (const [id, view] of this.edges) {
      if (liveEdges.has(id)) continue
      view.group.remove()
      this.edges.delete(id)
    }
    this.fit()
  }

  /** Refresh a positioned vertex and its incident paths, e.g. during dragging. */
  updateVertex(vertex: V) {
    const view = this.nodes.get(vertex.uuid!)
    if (!view) return
    this.drawNode(view, view.box.y)
    for (const edge of vertex.getAllEdges()) {
      const line = this.edges.get(edge.uuid!)
      if (line) this.drawEdge(line)
    }
    this.fit()
  }

  private drawNode(view: NodeView<V>, nextY: number) {
    const { vertex, group, rect, text } = view
    const title = this.options.nodeTitle?.(vertex) ?? vertex.title ?? ''
    const layout = this.options.layout?.(vertex, view.index)
    const width = Math.max(40, layout?.width ?? 192)
    const lines = titleLines(title, width - 28)
    const height = Math.max(layout?.height ?? 60, this.options.renderNode ? 0 : lines.length * 22 + 20)
    const x = layout?.x ?? vertex.point?.x ?? 0
    const y = layout?.y ?? vertex.point?.y ?? nextY
    view.box = { x, y, width, height }
    setAttributes(rect, { x, y, width, height })
    group.setAttribute('aria-label', title)
    if (this.options.renderNode) {
      if (!view.card) {
        view.card = svg('foreignObject')
        group.append(view.card)
        text.remove()
      }
      setAttributes(view.card, { x: x + 3, y: y + 3, width: width - 6, height: height - 6 })
      view.card.replaceChildren(this.options.renderNode(vertex))
    } else {
      setAttributes(text, { x: x + width / 2, y: y + height / 2 })
      text.replaceChildren(...lines.map((line, i) => {
        const span = svg('tspan', { x: x + width / 2, y: y + height / 2 + (i - (lines.length - 1) / 2) * 22 })
        span.textContent = line
        return span
      }))
    }
  }

  private drawEdge(view: EdgeView<E>) {
    const { edge, path, label, action } = view
    const from = this.nodes.get(edge.from.uuid!)!.box
    const to = this.nodes.get(edge.to.uuid!)!.box
    const { d, x, y } = connection(from, to)
    path.setAttribute('d', d)
    if (this.options.directed?.(edge) ?? edge.isDirected()) path.setAttribute('marker-end', `url(#${this.markerId})`)
    else path.removeAttribute('marker-end')
    label.textContent = this.options.edgeLabel?.(edge) ?? edge.title ?? ''
    setAttributes(label, { x, y: y - (action ? 13 : 0) })
    action?.setAttribute('transform', `translate(${x} ${y + (label.textContent ? 14 : 0)})`)
  }

  private fit() {
    if (this.options.autoFit === false) return
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
    for (const { box } of this.nodes.values()) {
      left = Math.min(left, box.x)
      top = Math.min(top, box.y)
      right = Math.max(right, box.x + box.width)
      bottom = Math.max(bottom, box.y + box.height)
    }
    for (const { label } of this.edges.values()) {
      const x = Number(label.getAttribute('x')), y = Number(label.getAttribute('y'))
      const half = Math.max(18, textWidth(label.textContent ?? '') / 2)
      left = Math.min(left, x - half)
      right = Math.max(right, x + half)
      top = Math.min(top, y - 20)
      bottom = Math.max(bottom, y + 34)
    }
    this.svg.setAttribute('width', String(this.nodes.size ? right - left + 48 : 240))
    this.svg.setAttribute('viewBox', this.nodes.size ? `${left - 24} ${top - 24} ${right - left + 48} ${bottom - top + 48}` : '0 0 240 120')
  }
}
