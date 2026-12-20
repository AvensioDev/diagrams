import {
  Diagram, layoutHierarchy, rectFromBox, type ContextMenuItem, type DiagramPoint,
  type NodePosition, type OrbitController, type Vertex,
} from '@avensio/diagrams'
import './map.css'

interface Topic {
  side: 'left' | 'right'
  color: string
}

type Card = Vertex<Topic>

const branches = [
  ['left', 'jade', 'Planting', 'Herbs', 'Vegetables', 'Pollinators'],
  ['left', 'plum', 'Community', 'Volunteers', 'Workshops', 'Tool sharing'],
  ['right', 'sky', 'Site design', 'Raised beds', 'Rainwater', 'Compost'],
  ['right', 'honey', 'Supplies', 'Seeds', 'Timber', 'Budget'],
] as const

function button(label: string, run: () => void) {
  const b = document.createElement('button')
  b.type = 'button'
  b.textContent = label
  b.addEventListener('click', run)
  return b
}

/** One graph, two cameras. This example owns the topic colors and the two-sided tree. */
export function showMap(host: HTMLElement) {
  const toolbar = document.createElement('div')
  toolbar.className = 'garden-tools'
  const stage = document.createElement('div')
  stage.className = 'garden-stage'
  const compact = host.clientWidth < 760
  const padding = compact ? 12 : 90
  stage.classList.toggle('compact', compact)
  const hint = document.createElement('p')
  hint.className = 'garden-hint'
  const status = document.createElement('output')
  status.className = 'garden-count'
  const switcher = document.createElement('div')
  switcher.className = 'garden-switch'
  const flat = button('Mind map', () => switchMode(false))
  const spatial = button('3D cloud', () => switchMode(true))
  switcher.append(flat, spatial)
  const add = button('+ Topic', addTopic)
  const rename = button('Rename', () => editor.beginRename())
  const remove = button('Delete', () => editor.deleteSelection())
  const arrange = button('Arrange', arrangeMap)
  const center = button('Center topic', () => {
    const node = single()
    if (node) orbit?.center(node)
  })
  toolbar.append(add, rename, remove, arrange)
  host.append(toolbar, stage, hint)

  let orbit: OrbitController<Card> | undefined
  let cloud = false
  const map: Diagram<Topic> = new Diagram<Topic>(stage, {
    schema: {
      dag: true,
      nodes: {
        main: { width: 166, height: 68, title: 'New map' },
        branch: { width: 148, height: 54, title: 'New branch' },
        topic: { width: 134, height: 44, title: 'New topic' },
      },
      edges: { branch: { end: 'none' } },
    },
    keyboardNavigation: true,
    nodeClass: vertex => vertex.data?.color ?? '',
    edgeClass: edge => edge.to.data?.color ?? '',
    routeEdge(edge, from, to) {
      if (cloud) return
      const y1 = from.y + from.height / 2, y2 = to.y + to.height / 2
      if (compact && edge.from.type !== 'main') {
        const left = edge.to.data?.side === 'left'
        const x1 = from.x + (left ? from.width : 0), x2 = to.x + (left ? to.width : 0)
        const x = x1 + (left ? 7 : -7)
        const d = `M ${x1} ${y1} H ${x} V ${y2} H ${x2}`
        return { d, x, y: (y1 + y2) / 2 }
      }
      if (compact || from.x < to.x + to.width && to.x < from.x + from.width) return
      const x1 = from.x + (from.x < to.x ? from.width : 0)
      const x2 = to.x + (from.x < to.x ? 0 : to.width)
      const x = (x1 + x2) / 2
      return { d: `M ${x1} ${y1} C ${x} ${y1}, ${x} ${y2}, ${x2} ${y2}`, x, y: (y1 + y2) / 2 }
    },
    onSelectionChange: refresh,
    contextMenu(target) {
      if (target.kind !== 'vertex') return [{ kind: 'action', label: 'Fit all topics', handler: fit }]
      const vertex = target.vertex
      const items: ContextMenuItem[] = cloud
        ? [{ kind: 'action', label: 'Center topic', handler: () => orbit?.center(vertex) }]
        : [
            { kind: 'action', label: 'Add child', handler: addTopic },
            { kind: 'action', label: 'Rename topic', handler: () => editor.beginRename(vertex) },
            { kind: 'action', label: 'Delete topic', handler: () => editor.deleteSelection() },
          ]
      if (vertex.outdeg()) items.push({ kind: 'action', label: 'Select branch', handler: () => map.selectMany(map.branch([vertex])) })
      return items
    },
    selectionContextMenu(vertices) {
      const items: ContextMenuItem[] = []
      const branch = map.branch(vertices)
      if (branch.size > vertices.size) items.push({ kind: 'action', label: 'Include descendants', handler: () => map.selectMany(branch) })
      if (!cloud) items.push({ kind: 'action', label: 'Delete ' + vertices.size + ' topics', handler: () => editor.deleteSelection() })
      items.push({ kind: 'action', label: 'Clear selection', handler: () => map.select(null) })
      return items
    },
  })
  const { graph } = map
  const root = map.addNode({ title: 'City garden', type: 'main' })
  for (const [side, color, name, ...leaves] of branches) {
    const data = { side, color }
    const group = map.addNode({ type: 'branch', title: name, data })
    map.connect(root, group, { type: 'branch' })
    for (const title of leaves) map.connect(group, map.addNode({ type: 'topic', title, data }), { type: 'branch' })
  }
  map.render()
  map.enableViewport()
  const editor = map.enableEditing({
    shortcuts: { addChild: 'Tab', rename: 'F2', deleteSelection: 'Delete' },
    addChild(parent) {
      const data = parent.data ?? { side: 'right', color: 'sky' }
      const box = map.getNode(parent.uuid)!.box
      const x = compact ? data.side === 'left' ? -164 : 30 : data.side === 'left' ? box.x - 206 : box.x + box.width + 72
      const center = map.getNode(root.uuid)?.box.y ?? 0
      const outward = box.y < center ? -1 : 1
      let y = compact ? box.y + (outward < 0 ? -60 : box.height + 16) : box.y + (box.height - 44) / 2
      while (map.nodesInRect(rectFromBox({ x, y, width: 134, height: 44 })).length) y += outward * 68
      return { type: 'topic', data, position: { x, y }, edge: { type: 'branch' } }
    },
    onChange: refresh,
  })

  function single() {
    return map.selectedVertices.size === 1 ? map.selectedVertices.values().next().value : undefined
  }

  function refresh() {
    const count = map.selectedVertices.size
    status.value = graph.vertices.size + ' topics · ' + count + ' selected'
    rename.disabled = center.disabled = count !== 1
    remove.disabled = !count
    add.disabled = count > 1
    add.textContent = count ? '+ Topic' : '+ Root'
  }

  function addTopic() {
    if (single()) editor.execute('addChild')
    else {
      let y = 0
      for (const card of graph.vertices) {
        const box = map.getNode(card.uuid)!.box
        y = Math.max(y, box.y + box.height + 56)
      }
      const vertex = map.addNode({ type: 'main', position: { x: -83, y } })
      map.render()
      map.select(vertex)
      map.viewport.reveal(map.getNode(vertex.uuid)!.box)
      editor.beginRename(vertex)
    }
  }

  function fit() {
    map.fitToContent(padding)
  }

  function arrangeMap() {
    const positions = new Map<Card, NodePosition>()
    const bounds = (card: Card) => map.getNode(card.uuid)!.box
    const children = (card: Card) => Array.from(graph.vertices).filter(v => card.getEdgeTo(v))
    if (compact && graph.vertices.has(root) && map.branch([root]).size === graph.vertices.size) {
      positions.set(root, { x: -bounds(root).width / 2, y: -bounds(root).height / 2 })
      for (const side of ['left', 'right']) {
        let below = 62
        children(root).filter(v => v.data?.side === side).forEach((group, i) => {
          let offset = i === 0 ? 62 : below
          for (const card of map.branch([group])) {
            const { width, height } = bounds(card)
            const indent = card === group ? 14 : 30
            positions.set(card, { x: side === 'left' ? -width - indent : indent, y: i ? offset : -offset - height })
            offset += height + 14
          }
          if (i) below = offset
        })
      }
      map.setPositions(positions)
      fit()
      return
    }
    let top = 0
    for (const main of graph.vertices) {
      if (main.indeg()) continue
      const origin = { ...bounds(main), x: -bounds(main).width / 2, y: 0 }
      const tree = new Map<Card, NodePosition>([[main, origin]])
      for (const direction of ['left', 'right'] as const) {
        const layout = layoutHierarchy(main,
          card => children(card).filter(v => card !== main || v.data?.side === direction),
          card => card === main ? origin : bounds(card), { direction, spacingX: 76, spacingY: 16 })
        for (const [card, point] of layout) {
          tree.set(card, { x: point.x, y: point.y + (origin.height - bounds(card).height) / 2 })
        }
      }
      const offset = top - Math.min(...Array.from(tree.values(), p => p.y))
      for (const [card, p] of tree) {
        positions.set(card, { x: p.x, y: p.y + offset })
        top = Math.max(top, p.y + offset + bounds(card).height + 56)
      }
    }
    map.setPositions(positions)
    fit()
  }

  function switchMode(next: boolean) {
    if (cloud === next) return
    cloud = next
    if (cloud) {
      const points = cloudPositions(map, compact)
      orbit = map.enableOrbit({
        position: card => points.get(card) ?? { x: 0, y: 0, z: 0 },
        radius: 400, distance: 1400,
        weight: card => card.type === 'main' ? 1.1 : compact ? 0.88 : 0.94,
        edgeWeight: edge => edge.from.type === 'main' ? 2 : 1.3,
      })
      fit()
    } else {
      orbit?.dispose()
      orbit = undefined
    }
    updateMode()
  }

  function updateMode() {
    flat.setAttribute('aria-pressed', String(!cloud))
    spatial.setAttribute('aria-pressed', String(cloud))
    stage.classList.toggle('cloud', cloud)
    if (cloud) toolbar.replaceChildren(center, button('Reset rotation', () => orbit?.reset()))
    else toolbar.replaceChildren(add, rename, remove, arrange)
    hint.textContent = cloud
      ? 'Drag to rotate. Hover to trace connections. Double-click to center a topic. Scroll to zoom.'
      : 'Tab adds a child. Double-click or F2 to rename. Delete removes the selection. Ctrl + right-drag moves whole branches.'
    map.mountControls({
      slots: { topLeft: switcher, bottomLeft: status },
      padding,
      actions: cloud ? { reset: () => orbit?.reset() } : {},
    })
    refresh()
  }

  arrangeMap()
  map.select(root)
  updateMode()
  return { map, editor, dispose() { map.dispose(); toolbar.remove(); stage.remove(); hint.remove() } }
}

function cloudPositions(map: Diagram<Topic>, compact: boolean) {
  const cards = [...map.graph.vertices]
  const points = new Map<Card, DiagramPoint>()
  const groups = [...new Set(cards.map(v => v.data?.color).filter(Boolean))]
  let centers = 0
  for (const card of cards) {
    const color = card.data?.color
    if (!color) {
      const box = map.getNode(card.uuid)!.box
      const y = compact ? box.y + box.height / 2 : centers ? 250 + centers * 110 : 0
      points.set(card, { x: 0, y, z: centers ? 0 : 120 })
      centers++
      continue
    }
    const branch = groups.indexOf(color)
    const leaves = cards.filter(v => v.data?.color === color && v.type !== 'branch')
    const index = leaves.indexOf(card)
    const angle = [-0.75, 0.75, -0.25, 0.25][branch] * Math.PI
    const theta = angle + (index < 0 ? 0 : (index - (leaves.length - 1) / 2) * Math.PI / (2 * leaves.length))
    if (compact) {
      const box = map.getNode(card.uuid)!.box
      const z = Math.sin(theta * 2 + index) * 112
      const depth = 1 - z / 1400
      points.set(card, {
        x: (box.x + box.width / 2) * depth, y: (box.y + box.height / 2) * depth, z,
      })
    } else points.set(card, {
      x: Math.cos(theta) * (index < 0 ? 230 : 450),
      y: Math.sin(theta) * (index < 0 ? 122 : 228),
      z: Math.sin(theta * 2 + index) * 165,
    })
  }
  return points
}
