/** Stable domain IDs. A graph may have many small, differently filtered views. */
export interface GraphTarget {
  graphId: string
  revision?: string
  nodeId?: string
  edgeId?: string
}

export interface GraphHit {
  target: GraphTarget
  label: string
  graphLabel: string
  kind?: 'graph' | 'node' | 'edge'
}

export interface GraphPage {
  items: GraphHit[]
  offset: number
  total: number
}

export interface DiagramNavigation {
  navigator: GraphNavigator
  current(): GraphHit | undefined
  capture?(): unknown
  search?(query: string, scope: 'graph' | 'linked', offset: number, signal: AbortSignal): Promise<GraphPage>
  /** Static links for small graphs. For lazy loading supply hasLinks and links instead. */
  references?: ReadonlyMap<string, readonly GraphHit[]>
  hasLinks?(vertexId: string): boolean
  links?(vertexId: string, offset: number, signal: AbortSignal): Promise<GraphPage>
}

interface Visit {
  hit: GraphHit
  state?: unknown
}

export type GraphNavigationEvent =
  | { type: 'start' | 'open' | 'restore', hit: GraphHit }
  | { type: 'error', hit: GraphHit, error: unknown }
  | { type: 'reset' }

/** Share one history across diagram mounts. Only resolved destinations become visits. */
export class GraphNavigator {
  private visits: Visit[] = []
  private position = -1
  private pending?: AbortController
  private listeners = new Set<(event: GraphNavigationEvent) => void>()

  constructor(private resolveGraph: (hit: GraphHit, state: unknown, signal: AbortSignal) => Promise<void> | void) {}

  get history() { return this.visits.map(v => v.hit) }
  get index() { return this.position }
  get busy() { return !!this.pending }

  subscribe(listener: (event: GraphNavigationEvent) => void) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private notify(event: GraphNavigationEvent) {
    for (const listener of this.listeners) listener(event)
  }

  reset() {
    this.pending?.abort()
    this.pending = undefined
    this.visits = []
    this.position = -1
    this.notify({ type: 'reset' })
  }

  async open(source: DiagramNavigation, destination: GraphHit | number) {
    if (this.busy) return
    const origin = source.current()
    if (!origin) return
    const restore = typeof destination === 'number'
    const next = restore ? this.visits[destination] : { hit: destination }
    if (!next) return
    const from = { hit: origin, state: source.capture?.() }
    const controller = this.pending = new AbortController()
    this.notify({ type: 'start', hit: next.hit })
    try {
      await this.resolveGraph(next.hit, next.state, controller.signal)
    } catch (error) {
      if (controller.signal.aborted) return
      this.pending = undefined
      this.notify({ type: 'error', hit: next.hit, error })
      throw error
    }
    if (controller.signal.aborted) return
    this.pending = undefined
    if (this.position < 0 || this.visits[this.position].hit.target.graphId !== origin.target.graphId) {
      this.visits = this.visits.slice(0, this.position + 1)
      this.position = this.visits.push(from) - 1
    } else this.visits[this.position] = from
    if (restore) this.position = destination
    else {
      this.visits.splice(this.position + 1, Infinity, next)
      this.position++
    }
    if (this.visits.length > 40) {
      this.visits.shift()
      this.position--
    }
    this.notify({ type: restore ? 'restore' : 'open', hit: next.hit })
  }
}
