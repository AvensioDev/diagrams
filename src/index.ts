import { Graph, undirectedPairs, type Vertex, type Edge, AGraph, type GraphProperties, type GraphEvents, type IEdge, type IVertex } from '@avensio/graph'
import { connection, projectedLink, setAttributes, svg, textWidth, titleLines, type NodeBox } from './svg.js'
import { layoutHierarchy, type HierarchyLayoutOptions, type HierarchySource, type LayoutDirection } from './layout.js'
import type { DiagramPoint } from './point.js'
import { planLayers, type DagLayoutOptions, type LayeredLayoutOptions } from './layered.js'
import { LayerRoutes, type SavedRouting } from './layerRouting.js'
import type { ViewBoxLike } from './camera.js'
import { PortLayer, portRoute, type DiagramPort, type EdgePorts, type PortOptions, type PortConnection } from './ports.js'
import { assertDag, checkDag, definition, validatePosition, type DiagramEdgeSpec, type DiagramNodeSpec, type DiagramSchema, type EdgeEndings, type NodePosition } from './schema.js'
import { EdgeMarkers } from './markers.js'
import { bindMovement, isCanvasTarget, type DiagramDragOptions } from './interaction.js'
import { DiagramEditor, type DiagramEditorOptions } from './DiagramEditor.js'
import type { SearchItem } from './controlPanels.js'
import { mountControls, type DiagramControlOptions } from './controls.js'
import { Orbit, type OrbitController, type OrbitOptions } from './orbit.js'
import { GroupLayer, type DiagramGroup } from './groups.js'
import { drawStatus, type NodeStatus } from './status.js'
import stylesheet from './style.css?inline'

export { Edge, Graph, Vertex, VertexEmitter, undirectedPairs } from '@avensio/graph'
export type { IEdge, IVertex, NodeRenderer, EmitterContext } from '@avensio/graph'
export type { NodeBox } from './svg.js'

export * from './navigation.js'
export * from './layout.js'
export type { OrbitPose } from './orbit.js'
export { layoutDag, layoutLayered, type DagLayoutOptions, type LayeredLayoutOptions } from './layered.js'
export type { DiagramPort, EdgePorts, PortConnection, PortEndpoint, PortOptions } from './ports.js'
export type { DiagramNodeType, DiagramEdgeType, DiagramSchema, DiagramNodeSpec, DiagramEdgeSpec, EdgeEnding, EdgeEndings, NodePosition } from './schema.js'
export type { NodeStatus } from './status.js'
export * from './camera.js'
export * from './projection.js'
export type { OrbitController, OrbitOptions } from './orbit.js'
export type { DiagramGroup } from './groups.js'
export type { SavedRouting } from './layerRouting.js'
export * from './edges.js'
export * from './ContextMenu.js'
export * from './viewport.js'
export * from './editor.js'
export * from './DiagramEditor.js'
export type { DiagramControl, DiagramControlOptions, ControlCorner, ControlSlot, DiagramLegend, LegendItem } from './controls.js'
export type { DiagramDragOptions } from './interaction.js'
export { downloadSVG, downloadPNG, exportSvgString } from './export.js'
export * from './drag.js'
export * from './point.js'
export * from './pan.js'
export { normalizeRect, rectFromBox, rectsIntersect, screenToWorld as screenToWorldFromSvg, worldToScreen as worldToScreenFromSvg, screenToWorldFromViewBox, worldToScreenFromViewBox, type Rect } from './geometry.js'
import { ContextMenu, type ContextMenuItem } from './ContextMenu.js'
import { bindMenuEvents } from './menuEvents.js'
import { downloadSvgText, downloadPNG, serializeDiagram } from './export.js'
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
  schema?: DiagramSchema<V>
  /** Create graph edges for accepted port gestures. An explicit onConnect takes precedence. */
  autoConnect?: boolean | Omit<DiagramEdgeSpec, 'ports'>
  nodeStatus?: (vertex: V) => NodeStatus | undefined
  keyboardNavigation?: boolean
  layout?: (vertex: V, index: number) => Partial<NodeBox>
  /** Restore the camera and routing independently of manual node positions. */
  initialViewBox?: ViewBoxLike
  initialRouting?: SavedRouting
  nodeTitle?: (vertex: V) => string
  renderNode?: ((vertex: V) => HTMLElement | undefined) | { emit(vertex: V): HTMLElement | undefined }
  nodeClass?: (vertex: V) => string
  /** Draw a named region around cards with the same group ID. */
  nodeGroup?: (vertex: V) => DiagramGroup | undefined
  edgeClass?: (edge: E) => string
  routeEdge?: (edge: E, from: Readonly<NodeBox>, to: Readonly<NodeBox>) => { d: string, x: number, y: number } | undefined
  onSelectionChange?: (vertices: ReadonlySet<V>) => void
  onSelect?: (vertex: V) => void
  edgeLabel?: (edge: E) => string
  directed?: (edge: E) => boolean
  edgeEndings?: (edge: E) => EdgeEndings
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
  status?: NodeStatus
  ports?: readonly DiagramPort[]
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
  // The halo is a child of the card. Its coordinates stay local while the
  // camera projects the entire group and exposes a different on-screen box.
  const [x, y, width, height] = ['x', 'y', 'width', 'height'].map(key => Number(node.rect.getAttribute(key)))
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
  private positions = new WeakMap<V, DiagramPoint>()
  private readonly edgeViews = new Map<string, EdgeView<E>>()
  private readonly reverseEdges = new Map<string, string>()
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
  private readonly markers = new EdgeMarkers(this.defs)
  private readonly ownsSvg: boolean
  private readonly ports?: PortLayer<V, E>
  private readonly groups?: GroupLayer<V>
  private routes?: LayerRoutes<V>
  private hierarchy?: LayoutDirection
  private previewRoutes?: LayerRoutes<V>
  private extraEdges?: DiagramControlOptions['extraEdges']
  private movement?: AbortController
  private editor?: DiagramEditor<Data, V, E>
  private removeControls?: () => void
  private orbit?: Orbit<V, E>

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
    if (this.options.schema?.dag) assertDag(this.graph.vertices, this.graph.edges)
    this.ownsSvg = !(host instanceof SVGSVGElement)
    this.svg = host instanceof SVGSVGElement ? host : svg('svg')
    this.viewport = new DiagramViewport(this.svg, {}, false)
    if (this.options.initialRouting) this.routes = LayerRoutes.restore(this.options.initialRouting, this.graph.vertices)
    this.svg.classList.add('av-diagram')
    this.style.textContent = stylesheet
    this.defs.append(this.style)
    this.svg.append(this.defs, this.edgesGroup, this.nodesGroup)
    if (this.options.nodeGroup) {
      this.groups = new GroupLayer(this.options.nodeGroup)
      this.edgesGroup.before(this.groups.element)
    }
    if (this.options.ports || Object.values(this.options.schema?.nodes ?? {}).some(type => type.ports)) {
      const { autoConnect, onConnect, onInvalidConnection } = this.options
      const spec = typeof autoConnect === 'object' && !onConnect ? autoConnect : {}
      this.ports = new PortLayer(this.svg, this.viewport, {
        validateConnection: request => this.checkPorts(request, spec),
        onInvalidConnection,
        onConnect: onConnect ?? (autoConnect ? ({ from, to }) => {
          this.createConnection(from.vertex, to.vertex, { ...spec, ports: { from: from.port.id, to: to.port.id } })
        } : undefined),
      }, this.lifecycle.signal)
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
    if (this.options.initialViewBox) this.viewport.setViewBox(this.options.initialViewBox)
  }

  /** Add a real graph vertex. Layout overrides live only in this view. */
  addNode(spec: DiagramNodeSpec<Data> = {}): V {
    if (spec.position) validatePosition(spec.position)
    const type = definition(this.options.schema?.nodes, spec.type)
    const vertex = this.graph.createVertex(spec.title ?? type?.title ?? 'New node', undefined, spec.data)
    if (spec.type !== undefined) vertex.type = spec.type
    // Let graph events batch an entire import, including positioned cards.
    if (spec.position) this.positions.set(vertex, { z: 0, ...spec.position })
    this.graph.addVertex(vertex)
    return vertex
  }

  /** Resolve static or data-dependent ports, including explicit callback overrides. */
  portsOf(vertex: V) {
    const ports = this.options.ports ?? definition(this.options.schema?.nodes, vertex.type)?.ports
    return (typeof ports === 'function' ? ports(vertex) : ports) ?? []
  }

  /** Resolve the endpoint IDs with the same mapping as the rendered connection. */
  edgePortsOf(edge: E): EdgePorts | undefined {
    return this.options.edgePorts ? this.options.edgePorts(edge) : edge.data?.diagramPorts ?? edge.ports
  }

  private isDirected(spec: DiagramEdgeSpec) {
    return spec.directed ?? definition(this.options.schema?.edges, spec.type)?.directed ?? true
  }

  private checkEndpoints(from: V, to: V, spec: DiagramEdgeSpec) {
    const { vertices, edges } = this.graph
    if (!vertices.has(from) || !vertices.has(to)) return 'Both endpoints must belong to this graph.'
    return this.options.schema?.dag ? checkDag(from, to, this.isDirected(spec), edges) : true
  }

  private checkPorts(request: PortConnection<V>, spec: DiagramEdgeSpec) {
    const valid = this.checkEndpoints(request.from.vertex, request.to.vertex, spec)
    if (valid !== true) return valid
    return this.options.validateConnection?.(request) ?? true
  }

  /** Run the same preflight as connect(), without changing the graph. */
  canConnect(from: V, to: V, spec: DiagramEdgeSpec = {}): true | string {
    if (!spec.ports) return this.checkEndpoints(from, to, spec)
    const output = this.portsOf(from).find(p => p.direction === 'output' && p.id === spec.ports!.from)
    const input = this.portsOf(to).find(p => p.direction === 'input' && p.id === spec.ports!.to)
    if (!output || !input) return 'Unknown output or input port.'
    const valid = this.checkPorts({ from: { vertex: from, port: output }, to: { vertex: to, port: input } }, spec)
    return valid === true ? true : valid || 'Connection not allowed'
  }

  /** Create a graph connection or throw RangeError before mutation on rejection. */
  connect(from: V, to: V, spec: DiagramEdgeSpec = {}): E {
    const valid = this.canConnect(from, to, spec)
    if (valid !== true) throw new RangeError(valid)
    return this.createConnection(from, to, spec)
  }

  private createConnection(from: V, to: V, spec: DiagramEdgeSpec) {
    const edge = this.graph.createEdge(from, to, spec.title ?? '', this.isDirected(spec))
    if (spec.type !== undefined) edge.type = spec.type
    if (spec.ports) {
      edge.ports = { ...spec.ports }
      // Keep the existing diagram data contract and the graph writer on the same pair.
      edge.data = { ...edge.data, diagramPorts: edge.ports }
    }
    return edge
  }

  /** Remove a connection and, for an undirected pair, its other adjacency entry. */
  disconnect(edge: E) {
    if (!this.graph.edges.has(edge)) return false
    if (!edge.isDirected()) {
      for (const [reverse, forward] of undirectedPairs(this.graph.edges)) {
        if (edge === forward || edge === reverse) {
          this.graph.removeEdge(edge === forward ? reverse : forward)
          break
        }
      }
    }
    return this.graph.removeEdge(edge)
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
    const nodes = [...this.nodes.values()].filter(node => node.group.style.display !== 'none')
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
      schema: this.options.schema,
      ...options,
      filter: vertex => (this.options.filter?.(vertex) ?? true) && filter(vertex),
    })
    this.views.add(view)
    view.detach = () => this.views.delete(view)
    return view
  }

  private graphHierarchy(extraEdges?: DiagramControlOptions['extraEdges']) {
    if (this.redrawPending) this.draw()
    const children = new Map<IVertex<Data>, V[]>()
    const parents = new Map<IVertex<Data>, V>()
    const add = (source: string, target: string) => {
      const from = this.nodes.get(source)?.vertex
      const to = this.nodes.get(target)?.vertex
      if (!from || !to) return
      const row = children.get(from)
      if (row) row.push(to)
      else children.set(from, [to])
      if (!parents.has(to)) parents.set(to, from)
    }
    for (const edge of this.graph.edges) add(edge.from.uuid!, edge.to.uuid!)
    for (const edge of extraEdges?.() ?? []) add(edge.source, edge.target)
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
        return { ...view.box, z: this.positions.get(view.vertex)?.z ?? node.point?.z }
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
    const { positions, routing } = this.layerPlan(options, mode)
    this.routes = new LayerRoutes(routing)
    this.applyLayoutPositions(positions)
    return positions
  }

  private layerPlan(options: LayeredLayoutOptions, mode: 'dag' | 'layered', extraEdges?: DiagramControlOptions['extraEdges']) {
    const source = this.graphHierarchy(extraEdges)
    const vertices = Array.from(this.nodes.values(), view => view.vertex)
    const bounds = (vertex: V) => {
      const { size } = this.nodes.get(vertex.uuid!)!
      return { ...source.bounds(vertex), ...cardSize(size, options.direction) }
    }
    return planLayers(vertices, source.children, bounds, options, mode)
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
    for (const [vertex, point] of positions) this.positions.set(this.nodes.get(vertex.uuid!)!.vertex, { ...point })
    if (positions.size) this.draw()
  }

  /** Current view coordinates, independent of graph storage and other views. */
  positionOf(vertex: V): DiagramPoint | undefined {
    if (this.redrawPending) this.draw()
    const view = this.nodes.get(vertex.uuid!)
    if (!view || view.vertex !== vertex) return
    return { x: view.box.x, y: view.box.y, z: this.positions.get(vertex)?.z ?? vertex.point?.z ?? 0 }
  }

  /** Set absolute view positions in one pass, without replacing cards or refitting. */
  setPositions(positions: ReadonlyMap<V, NodePosition>) {
    if (this.redrawPending) this.draw()
    for (const point of positions.values()) validatePosition(point)
    const moved = new Set<IVertex<Data>>()
    for (const [vertex, point] of positions) {
      const view = this.nodes.get(vertex.uuid!)
      if (!view || view.vertex !== vertex) continue
      this.positions.set(vertex, { x: point.x, y: point.y, z: point.z ?? this.positions.get(vertex)?.z ?? vertex.point?.z ?? 0 })
      this.placeNode(view, point.x, point.y, this.options.nodeTitle?.(vertex) ?? vertex.title ?? '')
      moved.add(vertex)
    }
    if (!moved.size) return
    if (this.orbit || this.hierarchy) return this.draw()
    this.groups?.draw(this.nodes.values())
    this.routes?.updateBounds(this.nodes.values())
    for (const line of this.edgeViews.values()) {
      if (this.routes || moved.has(line.edge.from) || moved.has(line.edge.to)) this.drawEdge(line)
    }
    this.ports?.refreshTargets()
  }

  /** Visible roots and their outgoing descendants, with cycles and shared children visited once. */
  branch(roots: Iterable<V>): Set<V> {
    const source = this.graphHierarchy()
    const vertices = new Set(Array.from(roots).filter(v => this.nodes.get(v.uuid!)?.vertex === v))
    for (const vertex of vertices) for (const child of source.children(vertex)) vertices.add(child)
    return vertices
  }

  /** Resume using the layout callback and graph coordinates in this view. */
  resetLayout() {
    this.routes = undefined
    this.positions = new WeakMap()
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

  /** Resolve a node target within this canvas only, excluding nested views. */
  vertexAt(target: EventTarget | null): V | undefined {
    if (!(target instanceof Element) || target.closest('svg.av-diagram') !== this.svg) return
    const group = target.closest('[data-vertex]')
    return this.nodes.get(group?.getAttribute('data-vertex') ?? '')?.vertex
  }

  /** Show a configurable, fixed-size control overlay. Returns a disposer. */
  mountControls(options: DiagramControlOptions = {}) {
    this.removeControls?.()
    this.extraEdges = options.extraEdges
    return this.removeControls = mountControls({
      svg: this.svg, viewport: this.viewport,
      fitToContent: padding => this.fitToContent(padding),
      items: () => this.searchItems(options.searchLabel),
      clearMatch: () => this.clearMatch(),
      layout: direction => this.arrange(direction),
    }, options)
  }

  arrange(direction?: LayoutDirection) {
    this.hierarchy = direction
    if (direction) this.svg.dataset.hierarchy = direction
    else delete this.svg.dataset.hierarchy
    this.draw()
  }

  /** Refresh link badges after the host has loaded new link metadata. */
  refreshNavigation() {
    this.svg.dispatchEvent(new Event('av-navigation-refresh'))
  }

  /** Center a rendered target after the host has revealed it. No selection events. */
  reveal(id: string, target?: string, edge?: string) {
    if (this.redrawPending) this.draw()
    this.focusMatch(id, false, target, edge)
  }

  private clearMatch() {
    this.svg.querySelectorAll('[data-search-hit]').forEach(element => element.removeAttribute('data-search-hit'))
  }

  private *searchItems(searchLabel: DiagramControlOptions['searchLabel']): Iterable<SearchItem> {
    if (this.redrawPending) this.draw()
    const title = (id: string) => this.nodes.get(id)?.vertex.title || id
    for (const [id, { vertex, group }] of this.nodes) {
      const label = searchLabel?.('node', id) || group.getAttribute('aria-label') || title(id)
      const content = [...group.children].filter(child => !child.classList.contains('av-graph-link'))
        .map(child => child.textContent)
      yield { kind: 'node', id, label, text: [vertex.title, vertex.type, ...content].join(' '),
        focus: (activate) => this.focusMatch(id, activate) }
    }
    const edgeItem = (id: string, a: string, b: string, name?: string): SearchItem => ({
      kind: 'edge', id, label: [searchLabel?.('edge', id) || name, title(a) + ' → ' + title(b)].filter(Boolean).join(' · '),
      text: [a, b, name].join(' '), focus: () => this.focusMatch(a, false, b, id),
    })
    for (const [id, { edge, label }] of this.edgeViews)
      yield edgeItem(id, edge.from.uuid!, edge.to.uuid!, label.textContent || edge.title || edge.type)
    for (const e of this.extraEdges?.() ?? [])
      if (this.nodes.has(e.source) && this.nodes.has(e.target)) yield edgeItem(e.id, e.source, e.target, e.label)
  }

  private focusMatch(id: string, activate: boolean, target?: string, edge?: string) {
    this.clearMatch()
    const a = this.nodes.get(id), b = this.nodes.get(target ?? id)
    if (!a || !b) return
    this.orbit?.center(a.vertex)
    for (const item of [a, b]) item.group.setAttribute('data-search-hit', '')
    if (edge) this.getEdgePath(edge)?.setAttribute('data-search-hit', '')
    const x = Math.min(a.box.x, b.box.x), y = Math.min(a.box.y, b.box.y)
    const spanX = Math.max(a.box.x + a.box.width, b.box.x + b.box.width) - x
    const spanY = Math.max(a.box.y + a.box.height, b.box.y + b.box.height) - y
    const { width, height } = this.viewport.viewBox
    const scale = Math.max(spanX * 1.65 / width, spanY * 1.65 / height, Math.min(1, 200 / width))
    this.viewport.setViewBox({ minX: x + (spanX - width * scale) / 2, minY: y + (spanY - height * scale) / 2,
      width: width * scale, height: height * scale })
    if (activate) this.select(a.vertex)
  }

  /** Rotate a projected SVG view. Disposing the camera restores the original 2D layout. */
  enableOrbit(options: OrbitOptions<V, E> = {}): OrbitController<V> {
    this.orbit?.dispose()
    if (this.redrawPending) this.draw()
    this.ports?.cancel()
    const restore = this.viewport.save()
    const initialLayout = this.hierarchy
    const orbit = this.orbit = new Orbit<V, E>(this, options, () => {
      orbit.place(this.nodes.values(), false)
      for (const line of this.edgeViews.values()) this.positionEdge(line)
      orbit.styleEdges(this.edgeViews.values())
    }, () => {
      this.orbit = undefined
      if (this.lifecycle.signal.aborted) return
      orbit.restore(this.nodes.values(), this.edgeViews.values())
      this.groups?.draw(this.nodes.values())
      const routes = this.previewRoutes ?? this.routes
      routes?.updateBounds(this.nodes.values())
      for (const line of this.edgeViews.values()) this.drawEdge(line)
      if (initialLayout === this.hierarchy) restore()
      else this.fitToContent()
    })
    try {
      orbit.place(this.nodes.values(), true)
      for (const line of this.edgeViews.values()) this.drawEdge(line)
      orbit.styleEdges(this.edgeViews.values())
      this.fitToContent(50)
    } catch (error) {
      orbit.dispose()
      throw error
    }
    return orbit
  }

  /** Enable view-local movement without adding editing shortcuts. Returns a disposer. */
  enableDragging(options: DiagramDragOptions<V> = {}) {
    this.movement?.abort()
    const controller = this.movement = new AbortController()
    bindMovement(this, options, controller.signal, vertices => {
      // A cancelled drag must not pin cards previously owned by a layout callback.
      const automatic = Array.from(vertices).filter(v => !this.positions.has(v))
      return () => { for (const vertex of automatic) this.positions.delete(vertex) }
    })
    return () => controller.abort()
  }

  /** Enable an editor for this view. Calling again replaces its previous bindings. */
  enableEditing(options: DiagramEditorOptions<Data, V, E> = {}) {
    this.editor?.dispose()
    return this.editor = new DiagramEditor<Data, V, E>(this, options)
  }

  nodesInRect(rect: Rect): V[] {
    if (this.redrawPending) this.draw()
    return Array.from(this.nodes.values()).filter(node => rectsIntersect(rect, rectFromBox(node.box))).map(node => node.vertex)
  }

  /** A standalone SVG that DiagramIO can reopen. Flush batched edits first. */
  toSVG(): string {
    if (this.redrawPending) this.draw()
    const bounds = this.svg.hasAttribute('viewBox') ? undefined : this.contentBounds()
    return serializeDiagram(this.svg, this.graph, bounds)
  }

  exportSVG(fileName = 'diagram.svg') {
    downloadSvgText(this.toSVG(), fileName)
  }
  exportPNG(fileName = 'diagram.png') { downloadPNG(this.svg, fileName) }

  dispose() {
    this.removeControls?.()
    this.editor?.dispose()
    this.movement?.abort()
    this.detach?.()
    for (const child of this.subdiagrams) child.dispose()
    for (const view of this.views) view.dispose()
    this.activeMenu?.close()
    this.viewport.dispose()
    this.lifecycle.abort()
    this.orbit?.dispose()
    delete this.svg.dataset.hierarchy
    delete this.svg.dataset.avDiagram
    delete this.svg.dataset.graphId
    delete this.svg.dataset.graphTitle
    this.previewRoutes = undefined
    this.extraEdges = undefined
    this.routes = undefined
    this.selection.clear()
    this.highlightedVertices.clear()
    this.highlightedEdges.clear()
    this.nodes.clear()
    this.edgeViews.clear()
    this.reverseEdges.clear()
    this.defs.remove()
    this.nodesGroup.remove()
    this.groups?.element.remove()
    this.edgesGroup.remove()
    if (this.ownsSvg) this.svg.remove()
  }

  getNode(id: string): DiagramNode | undefined {
    if (this.redrawPending) this.draw()
    return this.nodes.get(id)
  }

  getEdgePath(id: string) {
    if (this.redrawPending) this.draw()
    return this.edgeViews.get(this.reverseEdges.get(id) ?? id)?.path
  }

  /** Find a rendered port by vertex UUID, direction and stable port ID. */
  getPort(vertexId: string, direction: DiagramPort['direction'], portId: string): SVGGElement | undefined {
    if (this.redrawPending) this.draw()
    const node = this.nodes.get(vertexId)
    return node && this.ports?.get(node.vertex, direction, portId)
  }

  /** Replace the highlight without redrawing cards, changing selection or fitting the viewport. */
  setHighlight(highlight: DiagramHighlight) {
    if (this.redrawPending) this.draw()
    this.highlightedVertices = updateHighlights(this.highlightedVertices, highlight.vertices ?? [], this.nodes, highlightNode)
    const edges = Array.from(highlight.edges ?? [], edge => {
      const id = typeof edge === 'string' ? edge : edge.uuid
      return this.reverseEdges.get(id ?? '') ?? edge
    })
    this.highlightedEdges = updateHighlights(this.highlightedEdges, edges, this.edgeViews, (edge, active) => {
      edge.group.toggleAttribute('data-highlighted', active)
    })
  }

  /** Clear both sets of highlights in this view. */
  clearHighlight() { this.setHighlight({}) }

  get selectedVertices(): ReadonlySet<V> { return new Set(this.selection) }

  selectMany(vertices: Iterable<V>) {
    if (this.redrawPending) this.draw()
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
    this.previewRoutes = undefined
    // The SVG itself carries the editable structure. Never serialize application data.
    setAttributes(this.svg, {
      'data-av-diagram': '1', 'data-graph-id': this.graph.uuid, 'data-graph-title': this.graph.title,
    })
    if (this.ports) this.ports.direction = this.hierarchy ?? this.routes?.geometry.direction ?? 'right'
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
          if (!isCanvasTarget(this.svg, event.target)) return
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
    if (this.hierarchy) {
      // Project over the measured cards. Keep manual and application coordinates intact.
      const plan = this.layerPlan({ direction: this.hierarchy }, 'layered', this.extraEdges)
      this.previewRoutes = new LayerRoutes(plan.routing)
      for (const [vertex, { x, y }] of plan.positions) {
        const card = this.nodes.get(vertex.uuid!)!
        this.placeNode(card, x, y, card.group.getAttribute('aria-label') ?? '')
      }
    }
    if (this.orbit) this.orbit.place(this.nodes.values(), true)
    else this.groups?.draw(this.nodes.values())
    const liveEdges = new Set<string>()
    const reverse = undirectedPairs(this.graph.edges)
    this.reverseEdges.clear()
    for (const [other, edge] of reverse) this.reverseEdges.set(other.uuid!, edge.uuid!)
    if (this.ports) this.routes ??= new LayerRoutes<V>()
    const routing = (this.previewRoutes ?? this.routes)?.geometry
    if (routing) {
      this.edgesGroup.dataset.direction = routing.direction
      this.edgesGroup.dataset.gap = String(routing.gap)
    } else {
      delete this.edgesGroup.dataset.direction
      delete this.edgesGroup.dataset.gap
    }
    for (const { group, vertex } of this.nodes.values()) {
      const layer = routing?.layers.get(vertex)
      if (layer) group.dataset.layer = String(layer.index)
      else delete group.dataset.layer
    }
    if (!this.orbit) (this.previewRoutes ?? this.routes)?.updateBounds(this.nodes.values())
    for (const edge of this.graph.edges) {
      if (reverse.has(edge)) continue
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
    this.orbit?.styleEdges(this.edgeViews.values())
    this.refreshNavigation()
    this.fit()
    this.ports?.refreshTargets()
  }

  /** Refresh a positioned vertex and its incident paths, e.g. during dragging. */
  updateVertex(vertex: V) {
    for (const view of this.views) view.render()
    if (this.orbit || this.hierarchy) return this.draw()
    const view = this.nodes.get(vertex.uuid!)
    if (!view) return
    this.drawNode(view, view.box.y)
    if (view.group.querySelector('.av-graph-link')) this.refreshNavigation()
    this.groups?.draw(this.nodes.values())
    if (this.routes) {
      this.routes.updateBounds(this.nodes.values())
      for (const line of this.edgeViews.values()) this.drawEdge(line)
    } else for (const edge of vertex.getAllEdges()) {
      const line = this.edgeViews.get(edge.uuid!)
      if (line) this.drawEdge(line)
    }
    this.fit()
    this.ports?.refreshTargets()
  }

  private drawNode(view: NodeView<V>, nextY: number) {
    const { vertex, group, text } = view
    const type = definition(this.options.schema?.nodes, vertex.type)
    const title = this.options.nodeTitle?.(vertex) ?? vertex.title ?? ''
    const layout = this.options.layout?.(vertex, view.index)
    const cardWidth = Math.max(40, layout?.width ?? type?.width ?? 192)
    group.dataset.nodeType = vertex.type ?? ''
    group.dataset.title = vertex.title ?? ''
    const className = this.options.nodeClass?.(vertex) ?? type?.className
    applyClasses(group, view.className, className)
    view.className = className
    const renderer = this.options.renderNode ?? type?.render
    const card = typeof renderer === 'function' ? renderer(vertex) : renderer?.emit(vertex)
    const lines = titleLines(title, cardWidth - 28)
    view.status = this.options.nodeStatus?.(vertex)
    const footerHeight = view.status ? 26 : 0
    const ports = this.portsOf(vertex)
    view.ports = ports
    const inputs = ports.filter(port => port.direction === 'input').length
    view.size = {
      width: cardWidth,
      height: Math.max(layout?.height ?? type?.height ?? 60, (card ? 0 : lines.length * 22 + 20) + footerHeight),
      portSpan: ports.length ? 24 * (Math.max(inputs, ports.length - inputs) + 1) : 0,
    }
    const position = this.positions.get(vertex)
    const x = position?.x ?? layout?.x ?? vertex.point?.x ?? 0
    const baseY = layout?.y ?? vertex.point?.y ?? nextY
    const y = position?.y ?? baseY
    group.setAttribute('aria-label', title)
    if (card) {
      if (!view.card) {
        view.card = svg('foreignObject')
        group.append(view.card)
        text.remove()
      }
      view.card.replaceChildren(card)
    } else {
      if (view.card) {
        view.card.remove()
        view.card = undefined
        group.append(text)
      }
      text.replaceChildren(...lines.map(line => {
        const span = svg('tspan')
        span.textContent = line
        return span
      }))
    }
    this.placeNode(view, x, y, title)
    return baseY
  }

  /** Reposition existing DOM so a drag preserves card contents, focus and port handles. */
  private placeNode(view: NodeView<V>, x: number, y: number, title: string) {
    const { group, vertex, rect, text, status } = view
    const { width, height } = cardSize(view.size, this.hierarchy ?? this.routes?.geometry.direction)
    const body = height - (status ? 26 : 0)
    view.box = { x, y, width, height }
    group.dataset.z = String(this.positions.get(vertex)?.z ?? vertex.point?.z ?? 0)
    setAttributes(rect, { x, y, width, height })
    if (this.highlightedVertices.has(vertex.uuid!)) highlightNode(view, true)
    if (view.card) {
      setAttributes(view.card, { x: x + 3, y: y + 3, width: width - 6, height: body - 6 })
    } else {
      setAttributes(text, { x: x + width / 2, y: y + body / 2 })
      const count = text.children.length
      for (let i = 0; i < count; i++) {
        setAttributes(text.children[i] as SVGElement, { x: x + width / 2, y: y + body / 2 + (i - (count - 1) / 2) * 22 })
      }
    }
    if (this.options.nodeStatus) drawStatus(group, title, view.box, status)
    this.ports?.draw(vertex, title, view.box, view.ports ?? [])
  }

  private drawEdge(view: EdgeView<E>) {
    const { edge, path, label } = view
    const type = definition(this.options.schema?.edges, edge.type)
    const className = this.options.edgeClass?.(edge) ?? type?.className
    applyClasses(view.group, view.className, className)
    view.className = className
    const text = this.options.edgeLabel?.(edge) ?? edge.title ?? ''
    if (label.textContent !== text) label.textContent = text
    const ends = this.options.edgeEndings?.(edge)
    const start = ends?.start ?? type?.start ?? 'none'
    const directed = this.options.directed?.(edge) ?? edge.isDirected()
    const end = ends?.end ?? type?.end ?? (directed ? 'arrow' : 'none')
    const ports = this.edgePortsOf(edge)
    setAttributes(view.group, {
      'data-from': edge.from.uuid!, 'data-to': edge.to.uuid!, 'data-directed': String(edge.isDirected()),
      'data-weight': edge.weight ?? 0, 'data-title': edge.title ?? '', 'data-edge-type': edge.type ?? '',
      'data-start': start, 'data-end': end,
    })
    if (ports) {
      view.group.dataset.fromPort = ports.from
      view.group.dataset.toPort = ports.to
    } else {
      delete view.group.dataset.fromPort
      delete view.group.dataset.toPort
    }
    const pins = this.positionEdge(view, start !== 'none', ports)
    this.markers.apply(path, 'start', start, pins)
    this.markers.apply(path, 'end', end, pins)
    view.group.setAttribute('aria-label', text || 'Connection')
  }

  /** Move geometry without rerunning style and content callbacks on camera frames. */
  private positionEdge(view: EdgeView<E>, startMarker = false, endpoints?: EdgePorts) {
    const { edge, path, label, action } = view
    const text = label.textContent ?? ''
    const from = this.nodes.get(edge.from.uuid!)!
    const to = this.nodes.get(edge.to.uuid!)!
    const routes = this.previewRoutes ?? this.routes
    const custom = this.hierarchy ? undefined : this.options.routeEdge?.(edge, from.box, to.box)
    const ports = custom || this.orbit ? undefined : this.ports?.edgeAnchors(endpoints, from.vertex, to.vertex)
    const outside = custom || this.orbit ? undefined : routes?.route(edge.uuid!, from, to, text, !!action, ports)
    view.routeBounds = outside?.bounds
    const { d, x, y } = custom ?? outside
      ?? (ports ? portRoute(ports.from, ports.to, routes?.geometry.direction ?? 'right', startMarker)
        : this.orbit ? projectedLink(from.box, to.box) : connection(from.box, to.box))
    path.setAttribute('d', d)
    setAttributes(label, { x, y: y - (action ? 13 : 0) })
    action?.setAttribute('transform', `translate(${x} ${y + (text ? 14 : 0)})`)
    return !!ports
  }

  private fit() {
    if (this.options.autoFit !== false && this.viewport.autoFit) this.fitToContent()
  }

  fitToContent(padding = 24) {
    this.viewport.fit(this.contentBounds(padding))
  }

  private contentBounds(padding = 24) {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity
    const include = (box: NodeBox) => {
      left = Math.min(left, box.x)
      top = Math.min(top, box.y)
      right = Math.max(right, box.x + box.width)
      bottom = Math.max(bottom, box.y + box.height)
    }
    if (this.groups && !this.orbit) for (const box of this.groups.boxes.values()) include(box)
    for (const { group, box } of this.nodes.values()) if (group.style.display !== 'none') include(box)
    for (const { label, routeBounds, group } of this.edgeViews.values()) {
      if (group.style.display === 'none') continue
      if (routeBounds) include(routeBounds)
      const x = Number(label.getAttribute('x')), y = Number(label.getAttribute('y'))
      const half = Math.max(18, textWidth(label.textContent ?? '') / 2)
      left = Math.min(left, x - half)
      right = Math.max(right, x + half)
      top = Math.min(top, y - 20)
      bottom = Math.max(bottom, y + 34)
    }
    return Number.isFinite(left)
      ? { minX: left - padding, minY: top - padding, width: right - left + 2 * padding, height: bottom - top + 2 * padding }
      : { minX: 0, minY: 0, width: 240, height: 120 }
  }
}
