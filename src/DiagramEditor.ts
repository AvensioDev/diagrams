import type { Edge, IEdge, IVertex, Vertex } from '@avensio/graph'
import type { Diagram } from './index.js'
import type { DiagramEdgeSpec, DiagramNodeSpec } from './schema.js'
import { editNodeTitle } from './editor.js'
import { rectFromBox } from './geometry.js'
import { isCanvasTarget, type DiagramDragOptions } from './interaction.js'

export type EditorCommand = 'addChild' | 'rename' | 'deleteSelection'

export type DiagramEdit<V, E> =
  | { kind: 'addChild', parent: V, vertex: V, edge: E }
  | { kind: 'rename', vertex: V, title: string }
  | { kind: 'deleteSelection', vertices: ReadonlySet<V> }

export interface DiagramEditorOptions<Data, V extends IVertex<Data> = Vertex<Data>, E extends IEdge<Data> = Edge<Data>> {
  drag?: DiagramDragOptions<V> | false
  /** Exact KeyboardEvent.key chords, for example Alt+Insert. False unbinds a command. */
  shortcuts?: Partial<Record<EditorCommand, string | false>>
  /** Return false to decline this parent or a spec to create a custom child. */
  addChild?: false | ((parent: V) => (DiagramNodeSpec<Data> & { edge?: DiagramEdgeSpec }) | false)
  /** Override the default vertex.title assignment, e.g. for custom card data. */
  rename?: false | ((vertex: V, title: string) => void)
  /** Initial editor text for a renderer backed by custom data. */
  readTitle?: (vertex: V) => string
  /** Override removal, or disable it. The default deletes exactly the selection and incident edges. */
  deleteSelection?: false | ((vertices: ReadonlySet<V>) => void)
  onChange?: (edit: DiagramEdit<V, E>) => void
}

const defaults = { addChild: 'Tab', rename: 'F2', deleteSelection: 'Delete' } as const

function matches(event: KeyboardEvent, shortcut: string | false) {
  if (!shortcut) return false
  const parts = shortcut.toLowerCase().split('+')
  const key = parts.pop()
  const modifiers = new Set(parts.map(part => part === 'control' ? 'ctrl' : part))
  for (const modifier of modifiers) if (!['ctrl', 'alt', 'meta', 'shift'].includes(modifier)) return false
  return event.key.toLowerCase() === key &&
    event.ctrlKey === modifiers.has('ctrl') && event.altKey === modifiers.has('alt') &&
    event.shiftKey === modifiers.has('shift') && event.metaKey === modifiers.has('meta')
}

/** The diagram operations needed by an editor or a compatible view adapter. */
export type DiagramEditorView<D, V extends IVertex<D>, E extends IEdge<D>> = Pick<Diagram<D, V, E>,
  'svg' | 'graph' | 'viewport' | 'selectedVertices' | 'enableDragging' | 'vertexAt' | 'getNode' |
  'addNode' | 'connect' | 'nodesInRect' | 'select' | 'setPositions' | 'render'>

/** A local command surface for keyboard, menu and toolbar actions. */
export class DiagramEditor<Data, V extends IVertex<Data> = Vertex<Data>, E extends IEdge<Data> = Edge<Data>> {
  private readonly events = new AbortController()
  private cancelTitle?: () => void

  constructor(private view: DiagramEditorView<Data, V, E>, private options: DiagramEditorOptions<Data, V, E> = {}) {
    const { svg } = view
    const { signal } = this.events
    if (!svg.hasAttribute('tabindex')) {
      svg.setAttribute('tabindex', '0')
      signal.addEventListener('abort', () => svg.removeAttribute('tabindex'))
    }
    if (options.drag !== false) signal.addEventListener('abort', view.enableDragging(options.drag))
    svg.addEventListener('dblclick', event => {
      if (svg.hasAttribute('data-orbit') || !isCanvasTarget(svg, event.target)) return
      const vertex = view.vertexAt(event.target)
      if (vertex && this.beginRename(vertex)) event.preventDefault()
    }, { signal })
    svg.addEventListener('keydown', event => {
      if (event.defaultPrevented || event.isComposing || svg.hasAttribute('data-orbit') || svg.hasAttribute('data-moving') ||
        !isCanvasTarget(svg, event.target)) return
      const focused = view.vertexAt(event.target)
      if (event.target !== svg && !focused) return
      if (event.key === 'Escape') {
        view.select(null)
        return
      }
      for (const command of Object.keys(defaults) as EditorCommand[]) {
        if (!matches(event, options.shortcuts?.[command] ?? defaults[command])) continue
        if (options[command] === false || command !== 'deleteSelection' && focused && focused !== this.single()) continue
        if (event.repeat ? view.selectedVertices.size : this.execute(command)) {
          event.preventDefault()
          event.stopPropagation()
        }
        break
      }
    }, { capture: true, signal })
  }

  private single(): V | undefined {
    const selected = this.view.selectedVertices
    return selected.size === 1 ? selected.values().next().value : undefined
  }

  /** Returns false when no action applies, so unrelated shortcuts still work. */
  execute(command: EditorCommand) {
    if (this.events.signal.aborted) return false
    if (command === 'deleteSelection') return this.deleteSelection()
    if (command === 'rename') return this.beginRename()
    const child = this.addChild()
    if (child) this.beginRename(child)
    return !!child
  }

  addChild(parent: V | undefined = this.single()): V | undefined {
    if (!parent || this.events.signal.aborted || this.options.addChild === false) return
    const { view } = this
    const origin = view.getNode(parent.uuid!)?.box
    if (!origin || !view.graph.vertices.has(parent)) return
    const spec = this.options.addChild?.(parent) ?? { type: parent.type }
    if (spec === false) return
    const vertex = view.addNode(spec)
    let edge: E
    try {
      edge = view.connect(parent, vertex, spec.edge)
    } catch (error) {
      view.graph.removeVertex(vertex)
      throw error
    }
    view.render()
    const node = view.getNode(vertex.uuid!)
    if (node && !spec.position) {
      const { width, height } = node.box
      const x = origin.x + origin.width + 72
      let y = origin.y + (origin.height - height) / 2
      while (view.nodesInRect(rectFromBox({ x, y, width, height })).some(other => other !== vertex)) y += height + 24
      view.setPositions(new Map([[vertex, { x, y }]]))
    }
    view.select(vertex)
    this.options.onChange?.({ kind: 'addChild', parent, vertex, edge })
    if (node) {
      view.viewport.reveal(node.box)
      node.group.focus({ preventScroll: true })
    }
    return vertex
  }

  /** Edit plain text in place. Enter saves, Shift+Enter inserts a line, Escape cancels. */
  beginRename(vertex: V | undefined = this.single()): boolean {
    if (!vertex || this.events.signal.aborted || this.options.rename === false) return false
    const { view } = this
    const node = view.getNode(vertex.uuid!)
    if (!node || !view.graph.vertices.has(vertex)) return false
    this.cancelTitle?.()
    const focus = () => node.group.focus({ preventScroll: true })
    const title = this.options.readTitle?.(vertex) ?? vertex.title ?? ''
    this.cancelTitle = editNodeTitle(view.svg, node.box, title, value => {
      this.cancelTitle = undefined
      if (value !== title) this.rename(vertex, value)
      if (document.activeElement === document.body) focus()
    }, 'Node title', {
      selectAll: true, commitOnEnter: true,
      onCancel: () => { this.cancelTitle = undefined; focus() },
    })
    return true
  }

  rename(vertex: V, title: string): boolean {
    const { view, options } = this
    if (this.events.signal.aborted || options.rename === false || !view.graph.vertices.has(vertex)) return false
    if (options.rename) options.rename(vertex, title)
    else vertex.title = title
    view.graph.emit('vertex:updated', vertex)
    view.render()
    options.onChange?.({ kind: 'rename', vertex, title })
    return true
  }

  deleteSelection(): boolean {
    const { view, options } = this
    const vertices = view.selectedVertices
    if (this.events.signal.aborted || !vertices.size || options.deleteSelection === false) return false
    this.cancelTitle?.()
    this.cancelTitle = undefined
    if (options.deleteSelection) options.deleteSelection(vertices)
    else {
      const removed: ReadonlySet<IVertex<Data>> = vertices
      for (const edge of view.graph.edges) {
        if (removed.has(edge.from) || removed.has(edge.to)) view.graph.removeEdge(edge)
      }
      for (const vertex of vertices) view.graph.removeVertex(vertex)
    }
    view.render()
    options.onChange?.({ kind: 'deleteSelection', vertices })
    view.svg.focus({ preventScroll: true })
    return true
  }

  dispose() {
    this.cancelTitle?.()
    this.cancelTitle = undefined
    this.events.abort()
  }
}
