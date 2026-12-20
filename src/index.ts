import { Graph, type Vertex, type Edge, AGraph, type GraphProperties, type GraphEvents, type IEdge, type IVertex } from '@avensio/graph'
import { connection, setAttributes, svg, textWidth, titleLines, type NodeBox } from './svg.js'
import { layoutHierarchy, type HierarchyLayoutOptions, type HierarchySource, type LayoutDirection } from './layout.js'
import type { DiagramPoint } from './point.js'
import { planLayers, type DagLayoutOptions, type LayeredLayoutOptions } from './layered.js'
import { LayerRoutes } from './layerRouting.js'
import { PortLayer, portRoute, type DiagramPort, type PortOptions } from './ports.js'
import { drawStatus, type NodeStatus } from './status.js'
import stylesheet from './style.css?inline'

export { Edge, Graph, Vertex, VertexEmitter } from '@avensio/graph'
export type { IEdge, IVertex, NodeRenderer, EmitterContext } from '@avensio/graph'
export type { NodeBox } from './svg.js'

export * from './layout.js'
export { layoutDag, layoutLayered, type DagLayoutOptions, type LayeredLayoutOptions } from './layered.js'
export type { DiagramPort, EdgePorts, PortConnection, PortEndpoint, PortOptions } from './ports.js'
export type { NodeStatus } from './status.js'
export * from './camera.js'
export * from './edges.js'
export * from './ContextMenu.js'
export * from './viewport.js'
export * from './editor.js'
export * from './export.js'
export * from './drag.js'
export * from './point.js'
export * from './pan.js'
export { normalizeRect, rectFromBox, rectsIntersect, screenToWorld as screenToWorldFromSvg, worldToScreen as worldToScreenFromSvg, screenToWorldFromViewBox, worldToScreenFromViewBox, type Rect } from './geometry.js'
import { ContextMenu, type ContextMenuItem } from './ContextMenu.js'
import { bindMenuEvents } from './menuEvents.js'
import { downloadSVG, downloadPNG } from './export.js'
import { rectFromBox, rectsIntersect, type Rect } from './geometry.js'
import { DiagramViewport, type ViewportOptions } from './viewport.js'

export type MenuTarget<V, E> = { kind: 'vertex', vertex: V } | { kind: 'edge', edge: E } | { kind: 'background' }
export type MenuResult = ContextMenu | readonly ContextMenuItem[] | undefined

export interface DiagramGraphTypes<Data, V extends IVertex<Data>, E extends IEdge<Data>> {
  properties?: GraphProperties<Data>
  comparator: AGraph<Data, V, E, GraphEvents<Data>>['comparator']
  vertexType: new () => V
  edgeType: new () => E
}

export interface DiagramOptions<V extends IVertex<unknown>, E extends IEdge<unknown>> extends PortOptions<V, E> {
  nodeStatus?: (vertex: V) => NodeStatus | undefined
  keyboardNavigation?: boolean
  layout?: (vertex: V, index: number) => Partial<NodeBox>
  nodeTitle?: (vertex: V) => string
  renderNode?: ((vertex: V) => HTMLElement | undefined) | { emit(vertex: V): HTMLElement | undefined }
  nodeClass?: (vertex: V) => string
  edgeClass?: (edge: E) => string
  routeEdge?: (edge: E, from: Readonly<NodeBox>, to: Readonly<NodeBox>) => { d: string, x: number, y: number }
  onSelectionChange?: (vertices: ReadonlySet<V>) => void
  onSelect?: (vertex: V) => void
  edgeLabel?: (edge: E) => string
  directed?: (edge: E) => boolean
  edgeAction?: { label: string, run: (edge: E) => void }
  /** Actions for a single target. An empty result leaves the canvas menu-free. */
  contextMenu?: (target: MenuTarget<V, E>) => MenuResult
  /** The sole source of actions while multiple vertices are selected in this view. */
  selectionContextMenu?: (vertices: ReadonlySet<V>, target: MenuTarget<V, E>) => MenuResult
  filter?: (vertex: V) => boolean
  autoFit?: boolean
}

export interface DiagramNode {
  group: SVGGElement
  rect: SVGRectElement
  text: SVGTextElement
  box: NodeBox
}

/** A view-local set of related vertices and edges, addressed by graph objects or UUIDs. */
export interface DiagramHighlight {
  vertices?: Iterable<IVertex<unknown> | string>
  edges?: Iterable<IEdge<unknown> | string>
}

function updateHighlights<T>(
  previous: ReadonlySet<string>, items: Iterable<string | { uuid?: string }>,
  views: ReadonlyMap<string, T>, toggle: (view: T, active: boolean) => void,
) {
  const ids = new Set<string>()
  for (const item of items) {
    const id = typeof item === 'string' ? item : item.uuid
    if (id) ids.add(id)
  }
  for (const id of previous) {
    if (ids.has(id)) continue
    const view = views.get(id)
    if (view) toggle(view, false)
  }
  for (const id of ids) {
    if (previous.has(id)) continue
    const view = views.get(id)
    if (view) toggle(view, true)
  }
  return ids
}

function applyClasses(group: SVGGElement, previous: string | undefined, next: string | undefined) {
  if (previous === next) return
  for (const token of (previous ?? '').split(/\s+/).filter(Boolean)) group.classList.remove(token)
  for (const token of (next ?? '').split(/\s+/).filter(Boolean)) group.classList.add(token)
}

function activate(group: SVGGElement, run: (event: MouseEvent | KeyboardEvent) => void) {
  setAttributes(group, { role: 'button', tabindex: 0 })
  group.addEventListener('click', run)
  group.addEventListener('keydown', event => {
    if (event.target !== group || (event.key !== 'Enter' && event.key !== ' ')) return
    event.preventDefault()
    event.stopPropagation()
    if (!event.repeat) run(event)
  })
}

type CardSize = { width: number, height: number, portSpan: number }
type NodeView<V> = DiagramNode & {
  vertex: V
  index: number
  position?: DiagramPoint
  size: CardSize
  className?: string
  card?: SVGForeignObjectElement
  highlight?: SVGRectElement
}
type EdgeView<E> = {
  edge: E
  className?: string
  group: SVGGElement
  path: SVGPathElement
  label: SVGTextElement
  action?: SVGGElement
  routeBounds?: NodeBox
}

function cardSize(size: CardSize, direction?: LayoutDirection) {
  const { width, height, portSpan } = size
  return direction === 'up' || direction === 'down'
    ? { width: Math.max(width, portSpan), height }
    : { width, height: Math.max(height, portSpan) }
}

function highlightNode(node: NodeView<unknown>, active: boolean) {
  node.group.toggleAttribute('data-highlighted', active)
  if (!active) {
    node.highlight?.remove()
    node.highlight = undefined
    return
  }
  if (!node.highlight) {
    node.highlight = svg('rect', { class: 'av-highlight', rx: 17, 'pointer-events': 'none' })
    node.group.append(node.highlight)
  }
  const { x, y, width, height } = node.box
  setAttributes(node.highlight, { x: x - 5, y: y - 5, width: width + 10, height: height + 10 })
}

/** Interactive SVG diagram with an owned or supplied graph and view-local selection. */
export class Diagram<
  Data = Record<string, unknown>, V extends IVertex<Data> = Vertex<Data>, E extends IEdge<Data> = Edge<Data>,
  BranchNode extends IVertex<Data> = never,
> {
  readonly svg: SVGSVGElement
  readonly edgesGroup = svg('g', { class: 'av-edges' })
  readonly style = svg('style')
  private readonly nodesGroup = svg('g', { class: 'av-nodes' })
  private readonly nodes = new Map<string, NodeView<V>>()
  private readonly edgeViews = new Map<string, EdgeView<E>>()
  private readonly markerId = 'av-arrow-' + crypto.randomUUID()
  private readonly selection = new Set<V>()
  private highlightedVertices = new Set<string>()
  private highlightedEdges = new Set<string>()
  private redrawPending = false

  readonly graph: AGraph<Data, V, E, GraphEvents<Data>>
  private readonly options: DiagramOptions<V, E>
  protected readonly lifecycle = new AbortController()
  private readonly subdiagrams = new Set<{ dispose(): void }>()
  private readonly views = new Set<Diagram<Data, V, E>>()
  private detach?: () => void
  private activeMenu?: ContextMenu
  private menuShell?: ContextMenu
  readonly viewport: DiagramViewport
  private readonly defs = svg('defs')
  private readonly ownsSvg: boolean
  private readonly ports?: PortLayer<V, E>
  private routes?: LayerRoutes<V>

  constructor(host: HTMLElement | SVGSVGElement, ...options: Vertex<Data> extends V ? Edge<Data> extends E ? [options?: DiagramOptions<V, E>] : never : never)
  constructor(host: HTMLElement | SVGSVGElement, graph: AGraph<Data, V, E, GraphEvents<Data>> | DiagramGraphTypes<Data, V, E>, options?: DiagramOptions<V, E>)
  constructor(host: HTMLElement | SVGSVGElement, source: AGraph<Data, V, E, GraphEvents<Data>> | DiagramGraphTypes<Data, V, E> | DiagramOptions<V, E> = {}, options: DiagramOptions<V, E> = {}) {
    if ('vertices' in source && 'edges' in source) {
      this.graph = source
      this.options = options
    } else if ('vertexType' in source) {
      this.graph = new AGraph(source.properties, source.comparator, source.vertexType, source.edgeType)
      this.options = options
    } else {
      // The implicit constructor overload only accepts the standard vertex and edge types.
      this.graph = new Graph<Data>() as unknown as AGraph<Data, V, E, GraphEvents<Data>>
      this.options = source
    }
    this.ownsSvg = !(host instanceof SVGSVGElement)
    this.svg = host instanceof SVGSVGElement ? host : svg('svg')
    this.viewport = new DiagramViewport(this.svg, {}, false)
    this.svg.classList.add('av-diagram')
    this.style.textContent = stylesheet
    const marker = svg('marker', {
      id: this.markerId, viewBox: '0 0 16 16', refX: 14, refY: 8, markerWidth: 16, markerHeight: 16,
      markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse',
    })
    marker.append(svg('path', { class: 'av-arrow', d: 'M 4 3.5 Q 7 6.5 12 8 Q 7 9.5 4 12.5' }))
    this.defs.append(this.style, marker)
    this.svg.append(this.defs, this.edgesGroup, this.nodesGroup)
    if (this.options.ports) {
      // The path ends at the pin's center. Keep its arrowhead outside the pin.
      const portMarker = marker.cloneNode(true) as SVGMarkerElement
      setAttributes(portMarker, { id: this.markerId + '-port', refX: 21 })
      this.defs.append(portMarker)
      this.ports = new PortLayer(this.svg, this.viewport, this.options, this.lifecycle.signal)
    }
    if (this.options.keyboardNavigation) {
      this.nodesGroup.addEventListener('keydown', event => this.navigate(event), { signal: this.lifecycle.signal })
    }
    if (host !== this.svg) host.append(this.svg)
    const hasMenu = this.options.contextMenu || this.options.selectionContextMenu
    if (hasMenu) this.svg.setAttribute('tabindex', '0')
    bindMenuEvents(this.svg, this.lifecycle.signal, hasMenu ? this.openMenu.bind(this) : undefined)
    const events = ['vertex:added', 'vertex:updated', 'vertex:removed', 'edge:added', 'edge:updated', 'edge:removed'] as const
    const queueDraw = () => {
      if (this.redrawPending) return
      this.redrawPending = true
      queueMicrotask(() => { if (this.redrawPending) this.draw() })
    }
    for (const event of events) this.graph.on(event, queueDraw)
    this.lifecycle.signal.addEventListener('abort', () => {
      this.redrawPending = false
      for (const event of events) this.graph.off(event, queueDraw)
    })
    this.draw()
  }

  private openMenu(element: Element, x: number, y: number) {
    if (!this.svg.contains(element)) return
    const node = element.closest('[data-vertex]')
    const edge = element.closest('[data-edge]')
    const vertex = this.nodes.get(node?.getAttribute('data-vertex') ?? '')?.vertex
    const relation = this.edgeViews.get(edge?.getAttribute('data-edge') ?? '')?.edge
    const target: MenuTarget<V, E> = vertex ? { kind: 'vertex', vertex } : relation ? { kind: 'edge', edge: relation } : { kind: 'background' }
    this.activeMenu?.close()
    let result: MenuResult
    if (this.selection.size > 1) {
      result = this.options.selectionContextMenu?.(this.selectedVertices, target)
    } else {
      if (!this.options.contextMenu) return
      if (vertex && !this.selection.has(vertex)) this.select(vertex)
      result = this.options.contextMenu(target)
    }
    if (!result) return
    if (result instanceof ContextMenu) this.activeMenu = result
    else {
      if (!result.length) return
      this.menuShell ??= new ContextMenu()
      this.menuShell.setItems(result)
      this.activeMenu = this.menuShell
    }
    this.activeMenu.show(x, y, node ?? edge ?? this.svg)
  }

  private navigate(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const target = event.target
    if (!(target instanceof SVGGElement) || target.parentNode !== this.nodesGroup) return
    const origin = this.nodes.get(target.dataset.vertex ?? '')
    if (!origin) return
    const nodes = [...this.nodes.values()]
    let next: NodeView<V> | undefined
    switch (event.key) {
      case 'Home': next = nodes[0]; break
      case 'End': next = nodes[nodes.length - 1]; break
      case 'ArrowRight':
      case 'ArrowLeft':
      case 'ArrowUp':
      case 'ArrowDown': {
        const horizontal = event.key === 'ArrowRight' || event.key === 'ArrowLeft'
        const sign = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : -1
        let best = Infinity
        for (const candidate of nodes) {
          const a = origin.box, b = candidate.box
          const dx = b.x - a.x + (b.width - a.width) / 2
          const dy = b.y - a.y + (b.height - a.height) / 2
          const distance = (horizontal ? dx : dy) * sign
          const score = distance + 2 * Math.abs(horizontal ? dy : dx)
          if (distance > 0 && score < best) {
            best = score
            next = candidate
          }
        }
        break
      }
      default: return
    }
    event.preventDefault()
    if (!next) return
    next.group.focus()
    this.viewport.reveal(next.box)
  }

  /** Create a nested diagram with its own empty graph and independent events. */
  createSubdiagram<ChildData = Data>(host: HTMLElement | SVGSVGElement, options: DiagramOptions<Vertex<ChildData>, Edge<ChildData>> = {}) {
    const child = new Diagram<ChildData>(host, options)
    this.subdiagrams.add(child)
    child.detach = () => this.subdiagrams.delete(child)
    return child
  }

  /** Display a live subset of this graph, with view-local layout and selection. */
  createView(host: HTMLElement | SVGSVGElement, filter: (vertex: V) => boolean, options: Omit<DiagramOptions<V, E>, 'filter'> = {}) {
    const view = new Diagram(host, this.graph, {
      ...options,
      filter: vertex => (this.options.filter?.(vertex) ?? true) && filter(vertex),
    })
    this.views.add(view)
    view.detach = () => this.views.delete(view)
    return view
  }

  private graphHierarchy() {
    if (this.redrawPending) this.draw()
    const children = new Map<IVertex<Data>, V[]>()
    const parents = new Map<IVertex<Data>, V>()
    for (const edge of this.graph.edges) {
      const from = this.nodes.get(edge.from.uuid!)?.vertex
      const to = this.nodes.get(edge.to.uuid!)?.vertex
      if (!from || !to) continue
      const row = children.get(from)
      if (row) row.push(to)
      else children.set(from, [to])
      if (!parents.has(to)) parents.set(to, from)
    }
    const { nodes, viewport } = this
    return {
      get roots() {
        // Natural roots take priority. Remaining candidates cover rootless cycles.
        const vertices = Array.from(nodes.values(), view => view.vertex)
        return vertices.filter(vertex => !parents.has(vertex)).concat(vertices.filter(vertex => parents.has(vertex)))
      },
      selected: this.selection.size === 1 ? this.selection.values().next().value : undefined,
      get viewportWidth() { return viewport.viewBox.width },
      children: (node: IVertex<Data>) => children.get(node) ?? [],
      siblings: (node: IVertex<Data>) => {
        const parent = parents.get(node)
        return parent ? children.get(parent)! : []
      },
      bounds: (node: IVertex<Data>) => {
        const view = this.nodes.get(node.uuid!)!
        return { ...view.box, z: view.position?.z ?? node.point?.z }
      },
    }
  }

  /** Editors can supply their domain's branch membership, order and measurements. */
  protected hierarchySource(): HierarchySource<V | BranchNode> { return this.graphHierarchy() }

  /** Arrange a directed graph, keeping cycles and self-loops in outside lanes. */
  arrangeLayered(options: LayeredLayoutOptions = {}): Map<V, DiagramPoint> {
    return this.arrangeLayers(options, 'layered')
  }

  /**
   * Place visible vertices after their predecessors and route shortcuts outside the layers.
   * Throws a RangeError for cycles before replacing this view's layout.
   */
  arrangeDag(options: DagLayoutOptions = {}): Map<V, DiagramPoint> {
    return this.arrangeLayers(options, 'dag')
  }

  private arrangeLayers(options: LayeredLayoutOptions, mode: 'dag' | 'layered') {
    const source = this.graphHierarchy()
    const vertices = Array.from(this.nodes.values(), view => view.vertex)
    const bounds = (vertex: V) => {
      const { size } = this.nodes.get(vertex.uuid!)!
      return { ...source.bounds(vertex), ...cardSize(size, options.direction) }
    }
    const { positions, routing } = planLayers(vertices, source.children, bounds, options, mode)
    this.routes = new LayerRoutes(routing)
    this.applyLayoutPositions(positions)
    return positions
  }

  /** Arrange the visible descendants of a vertex using this view's card dimensions. */
  arrangeHierarchy(root: V, options: HierarchyLayoutOptions<V> = {}): Map<V, DiagramPoint> {
    const source = this.graphHierarchy()
    if (this.nodes.get(root.uuid!)?.vertex !== root) return new Map()
    const positions = layoutHierarchy(root, source.children, source.bounds, options)
    if (positions.size) this.routes = undefined
    this.applyLayoutPositions(positions)
    return positions
  }

  private arrangeBranches(
    source: HierarchySource<V | BranchNode>, roots: Iterable<V | BranchNode>,
    options: HierarchyLayoutOptions<V | BranchNode>,
  ) {
    const positions = new Map<V | BranchNode, DiagramPoint>()
    const anchors = new Set<V | BranchNode>()
    const compare = (options.strategy ?? 'balanced') === 'balanced' ? source.compareChildren : undefined
    const children = (node: V | BranchNode) => {
      const row = Array.from(source.children(node)).filter(child => !anchors.has(child) && !positions.has(child))
      return compare ? row.sort(compare) : row
    }
    for (const root of roots) {
      if (anchors.has(root) || positions.has(root)) continue
      anchors.add(root)
      const firstRow = children(root)
      if (!firstRow.length) continue
      const descendants = layoutHierarchy(root, node => node === root ? firstRow : children(node), source.bounds, options)
      for (const [node, point] of descendants) {
        positions.set(node, point)
      }
    }
    if (positions.size) {
      this.routes = undefined
      this.applyLayoutPositions(positions)
    }
  }

  /** Place the descendants of the given root in columns to its right. */
  orderHierarchicallyRightLayout(from?: V | BranchNode) {
    if (!from) return
    const source = this.hierarchySource()
    let rootSiblingWidth: number | undefined
    for (const sibling of source.siblings(from)) {
      rootSiblingWidth = Math.max(rootSiblingWidth ?? 0, source.bounds(sibling).width)
    }
    this.arrangeBranches(source, [from], { strategy: 'columns', rootSiblingWidth })
  }

  /** Place one branch, or every root, in right-to-left rows. */
  orderHierarchically(from?: V | BranchNode) {
    const source = this.hierarchySource()
    this.arrangeBranches(source, from ? [from] : source.roots, { strategy: 'rows', viewportWidth: source.viewportWidth })
  }

  /** Center the sibling rows of one branch or every root. */
  orderHierarchically2(from?: V | BranchNode) {
    const source = this.hierarchySource()
    this.arrangeBranches(source, from ? [from] : source.roots, { strategy: 'centered', measureWidth: source.measureWidth })
  }

  /** Arrange the selected branch in the given direction. Center uses the row layout. */
  arrangeDescendants(direction: LayoutDirection | 'center') {
    const source = this.hierarchySource()
    if (!source.selected) return
    if (direction === 'center') this.orderHierarchically(source.selected)
    else this.arrangeBranches(source, [source.selected], { direction })
  }

  /** Arrange each branch using the original editor's parent-relative rings. */
  orderCyclic() {
    const source = this.hierarchySource()
    this.arrangeBranches(source, source.roots, { strategy: 'cyclic' })
  }

  protected applyLayoutPositions(positions: ReadonlyMap<V | BranchNode, DiagramPoint>) {
    for (const [vertex, point] of positions) this.nodes.get(vertex.uuid!)!.position = { ...point }
    if (positions.size) this.draw()
  }

  /** Resume using the layout callback and graph coordinates in this view. */
  resetLayout() {
    this.routes = undefined
    for (const view of this.nodes.values()) view.position = undefined
    this.draw()
  }

  enableViewport(options: ViewportOptions = {}) {
    this.viewport.enable({
      ...options,
      onSelection: rect => {
        this.selectMany(rect ? this.nodesInRect(rect) : [])
        options.onSelection?.(rect)
      },
    })
    return this.viewport
  }

  nodesInRect(rect: Rect): V[] {
    return Array.from(this.nodes.values()).filter(node => rectsIntersect(rect, rectFromBox(node.box))).map(node => node.vertex)
  }

  exportSVG(fileName = 'diagram.svg') { downloadSVG(this.svg, fileName) }
  exportPNG(fileName = 'diagram.png') { downloadPNG(this.svg, fileName) }

  dispose() {
    this.detach?.()
    for (const child of this.subdiagrams) child.dispose()
    for (const view of this.views) view.dispose()
    this.activeMenu?.close()
    this.viewport.dispose()
    this.lifecycle.abort()
    this.routes = undefined
    this.selection.clear()
    this.highlightedVertices.clear()
    this.highlightedEdges.clear()
    this.nodes.clear()
    this.edgeViews.clear()
    this.defs.remove()
    this.nodesGroup.remove()
    this.edgesGroup.remove()
    if (this.ownsSvg) this.svg.remove()
  }

  getNode(id: string): DiagramNode | undefined { return this.nodes.get(id) }
  getEdgePath(id: string) { return this.edgeViews.get(id)?.path }

  /** Find a rendered port by vertex UUID, direction and stable port ID. */
  getPort(vertexId: string, direction: DiagramPort['direction'], portId: string): SVGGElement | undefined {
    const node = this.nodes.get(vertexId)
    return node && this.ports?.get(node.vertex, direction, portId)
  }

  /** Replace the highlight without redrawing cards, changing selection or fitting the viewport. */
  setHighlight(highlight: DiagramHighlight) {
    this.highlightedVertices = updateHighlights(this.highlightedVertices, highlight.vertices ?? [], this.nodes, highlightNode)
    this.highlightedEdges = updateHighlights(this.highlightedEdges, highlight.edges ?? [], this.edgeViews, (edge, active) => {
      edge.group.toggleAttribute('data-highlighted', active)
    })
  }

  /** Clear both sets of highlights in this view. */
  clearHighlight() { this.setHighlight({}) }

  get selectedVertices(): ReadonlySet<V> { return new Set(this.selection) }

  selectMany(vertices: Iterable<V>) {
    const next = new Set(Array.from(vertices).filter(vertex => this.nodes.get(vertex.uuid!)?.vertex === vertex))
    this.activeMenu?.close()
    for (const vertex of this.selection) this.nodes.get(vertex.uuid!)?.group.setAttribute('aria-pressed', 'false')
    this.selection.clear()
    for (const vertex of next) {
      this.selection.add(vertex)
      this.nodes.get(vertex.uuid!)!.group.setAttribute('aria-pressed', 'true')
    }
    this.options.onSelectionChange?.(this.selectedVertices)
  }

  select(vertex: V | null) {
    this.selectMany(vertex ? [vertex] : [])
    if (vertex && this.selection.has(vertex)) this.options.onSelect?.(vertex)
  }

  render() {
    this.draw()
    for (const view of this.views) view.render()
  }

  private draw() {
    this.redrawPending = false
    if (this.ports) this.ports.direction = this.routes?.geometry.direction ?? 'right'
    let selectionChanged = false
    const liveNodes = new Set<string>()
    let nextY = 0
    let index = 0
    for (const vertex of this.graph.vertices) {
      if (this.options.filter && !this.options.filter(vertex)) continue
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
        view = {
          vertex, group, rect, text, index,
          box: { x: 0, y: 0, width: 0, height: 0 },
          size: { width: 0, height: 0, portSpan: 0 },
        }
        this.nodes.set(id, view)
        activate(group, event => {
          const current = this.nodes.get(id)!.vertex
          if (!event.shiftKey) return this.select(current)
          const next = new Set(this.selection)
          if (!next.delete(current)) next.add(current)
          this.selectMany(next)
        })
      }
      if (view.vertex !== vertex) {
        this.routes?.geometry.layers.delete(view.vertex)
        this.ports?.forget(view.vertex)
        view.position = undefined
        if (this.selection.delete(view.vertex)) {
          view.group.setAttribute('aria-pressed', 'false')
          selectionChanged = true
        }
      }
      view.vertex = vertex
      view.index = index++
      nextY = this.drawNode(view, nextY) + view.box.height + 104
    }
    for (const [id, view] of this.nodes) {
      if (liveNodes.has(id)) continue
      view.group.remove()
      this.routes?.geometry.layers.delete(view.vertex)
      this.ports?.forget(view.vertex)
      this.nodes.delete(id)
      if (this.selection.delete(view.vertex)) selectionChanged = true
    }
    if (selectionChanged) {
      this.activeMenu?.close()
      this.options.onSelectionChange?.(this.selectedVertices)
    }
    const liveEdges = new Set<string>()
    this.routes?.reset()
    for (const edge of this.graph.edges) {
      if (!edge.uuid) throw new Error('Diagram edges require a uuid')
      if (!this.nodes.has(edge.from.uuid!) || !this.nodes.has(edge.to.uuid!)) continue
      liveEdges.add(edge.uuid)
      let view = this.edgeViews.get(edge.uuid)
      if (!view) {
        const group = svg('g', { 'data-edge': edge.uuid })
        group.toggleAttribute('data-highlighted', this.highlightedEdges.has(edge.uuid))
        if (this.options.contextMenu || this.options.selectionContextMenu) group.setAttribute('tabindex', '0')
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
          activate(action, () => this.options.edgeAction!.run(this.edgeViews.get(id)!.edge))
          view.action = action
        }
        this.edgeViews.set(edge.uuid, view)
        this.edgesGroup.append(group)
      }
      view.edge = edge
      this.drawEdge(view)
    }
    for (const [id, view] of this.edgeViews) {
      if (liveEdges.has(id)) continue
      view.group.remove()
      this.edgeViews.delete(id)
    }
    this.fit()
    this.ports?.refreshTargets()
  }

  /** Refresh a positioned vertex and its incident paths, e.g. during dragging. */
  updateVertex(vertex: V) {
    for (const view of this.views) view.render()
    const view = this.nodes.get(vertex.uuid!)
    if (!view) return
    this.drawNode(view, view.box.y)
    for (const edge of vertex.getAllEdges()) {
      const line = this.edgeViews.get(edge.uuid!)
      if (line) this.drawEdge(line)
    }
    this.fit()
    this.ports?.refreshTargets()
  }

  private drawNode(view: NodeView<V>, nextY: number) {
    const { vertex, group, rect, text } = view
    const title = this.options.nodeTitle?.(vertex) ?? vertex.title ?? ''
    const layout = this.options.layout?.(vertex, view.index)
    const cardWidth = Math.max(40, layout?.width ?? 192)
    group.dataset.nodeType = vertex.type ?? ''
    const className = this.options.nodeClass?.(vertex)
    applyClasses(group, view.className, className)
    view.className = className
    const renderer = this.options.renderNode
    const card = typeof renderer === 'function' ? renderer(vertex) : renderer?.emit(vertex)
    const lines = titleLines(title, cardWidth - 28)
    const status = this.options.nodeStatus?.(vertex)
    const footerHeight = status ? 26 : 0
    const ports = this.options.ports?.(vertex) ?? []
    const inputs = ports.filter(port => port.direction === 'input').length
    view.size = {
      width: cardWidth,
      height: Math.max(layout?.height ?? 60, (card ? 0 : lines.length * 22 + 20) + footerHeight),
      portSpan: ports.length ? 24 * (Math.max(inputs, ports.length - inputs) + 1) : 0,
    }
    const { width, height } = cardSize(view.size, this.routes?.geometry.direction)
    const x = view.position?.x ?? layout?.x ?? vertex.point?.x ?? 0
    const baseY = layout?.y ?? vertex.point?.y ?? nextY
    const y = view.position?.y ?? baseY
    view.box = { x, y, width, height }
    setAttributes(rect, { x, y, width, height })
    if (this.highlightedVertices.has(vertex.uuid!)) highlightNode(view, true)
    group.setAttribute('aria-label', title)
    if (card) {
      if (!view.card) {
        view.card = svg('foreignObject')
        group.append(view.card)
        text.remove()
      }
      setAttributes(view.card, { x: x + 3, y: y + 3, width: width - 6, height: height - 6 - footerHeight })
      view.card.replaceChildren(card)
    } else {
      if (view.card) {
        view.card.remove()
        view.card = undefined
        group.append(text)
      }
      setAttributes(text, { x: x + width / 2, y: y + (height - footerHeight) / 2 })
      text.replaceChildren(...lines.map((line, i) => {
        const span = svg('tspan', { x: x + width / 2, y: y + (height - footerHeight) / 2 + (i - (lines.length - 1) / 2) * 22 })
        span.textContent = line
        return span
      }))
    }
    if (this.options.nodeStatus) drawStatus(group, title, view.box, status)
    this.ports?.draw(vertex, title, view.box, ports)
    return baseY
  }

  private drawEdge(view: EdgeView<E>) {
    const { edge, path, label, action } = view
    const from = this.nodes.get(edge.from.uuid!)!
    const to = this.nodes.get(edge.to.uuid!)!
    const className = this.options.edgeClass?.(edge)
    applyClasses(view.group, view.className, className)
    view.className = className
    label.textContent = this.options.edgeLabel?.(edge) ?? edge.title ?? ''
    const custom = this.options.routeEdge?.(edge, from.box, to.box)
    const ports = custom ? undefined : this.ports?.edgeAnchors(edge, from.vertex, to.vertex)
    const outside = custom ? undefined : this.routes?.route(edge.uuid!, from, to, label.textContent, !!action, ports)
    view.routeBounds = outside?.bounds
    const { d, x, y } = custom ?? outside
      ?? (ports ? portRoute(ports.from, ports.to, this.routes?.geometry.direction ?? 'right') : connection(from.box, to.box))
    path.setAttribute('d', d)
    const marker = ports ? this.markerId + '-port' : this.markerId
    if (this.options.directed?.(edge) ?? edge.isDirected()) path.setAttribute('marker-end', `url(#${marker})`)
    else path.removeAttribute('marker-end')
    view.group.setAttribute('aria-label', label.textContent || 'Connection')
    setAttributes(label, { x, y: y - (action ? 13 : 0) })
    action?.setAttribute('transform', `translate(${x} ${y + (label.textContent ? 14 : 0)})`)
  }

  private fit() {
    if (this.options.autoFit !== false && this.viewport.autoFit) this.fitToContent()
  }

  fitToContent(padding = 24) {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
    const include = (box: NodeBox) => {
      left = Math.min(left, box.x)
      top = Math.min(top, box.y)
      right = Math.max(right, box.x + box.width)
      bottom = Math.max(bottom, box.y + box.height)
    }
    for (const { box } of this.nodes.values()) include(box)
    for (const { label, routeBounds } of this.edgeViews.values()) {
      if (routeBounds) include(routeBounds)
      const x = Number(label.getAttribute('x')), y = Number(label.getAttribute('y'))
      const half = Math.max(18, textWidth(label.textContent ?? '') / 2)
      left = Math.min(left, x - half)
      right = Math.max(right, x + half)
      top = Math.min(top, y - 20)
      bottom = Math.max(bottom, y + 34)
    }
    const box = this.nodes.size
      ? { minX: left - padding, minY: top - padding, width: right - left + 2 * padding, height: bottom - top + 2 * padding }
      : { minX: 0, minY: 0, width: 240, height: 120 }
    this.viewport.fit(box)
  }
}
