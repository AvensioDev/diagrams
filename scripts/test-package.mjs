import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'

const manifest = JSON.parse(await readFile('package.json', 'utf8'))
for (const file of [manifest.browser, 'dist/io.iife.js', 'dist/io-licenses.md', ...Object.values(manifest.exports).flatMap(Object.values)]) await access(file)
const browserLicenses = await readFile('dist/diagrams-licenses.md', 'utf8')
for (const name of ['@avensio/graph', '@avensio/shared', '@avensio/event-emitter']) assert.ok(browserLicenses.includes(name))
const ioLicenses = await readFile('dist/io-licenses.md', 'utf8')
for (const name of ['@avensio/graph', '@ts-graphviz/ast', 'saxes']) assert.ok(ioLicenses.includes(name))
const esm = await import(manifest.name)
const require = createRequire(import.meta.url)
const cjs = require(manifest.name)
const graphEsm = await import('@avensio/graph')
const graphCjs = require('@avensio/graph')
assert.equal((await import(manifest.name + '/io')).GraphIO, (await import('@avensio/graph/io')).GraphIO)
assert.equal(require(manifest.name + '/io').GraphIO, require('@avensio/graph/io').GraphIO)
for (const name of ['Graph', 'Vertex', 'Edge', 'VertexEmitter']) {
  assert.equal(esm[name], graphEsm[name])
  assert.equal(cjs[name], graphCjs[name])
}
const browser = { crypto: globalThis.crypto, TextEncoder, TextDecoder }
runInNewContext(await readFile(manifest.browser, 'utf8'), browser)
assert.equal(browser.diagramsIO, undefined)
// Classic scripts also run on pages that supply no UTF-8 declaration.
runInNewContext(await readFile('dist/io.iife.js', 'latin1'), browser)
for (const [main, exchange] of [
  [esm, await import(manifest.name + '/io')],
  [cjs, require(manifest.name + '/io')],
  [browser.diagrams, browser.diagramsIO],
]) {
  const registry = new exchange.GraphIO()
  const io = new exchange.DiagramIO(registry)
  assert.equal(io.graphIO, registry)
  assert.ok(!registry.formats.some(f => f.id === 'svg'))
  const views = new exchange.DiagramIO()
  assert.ok(views.formats.includes(exchange.svg))
  const native = await views.read(`<svg xmlns="http://www.w3.org/2000/svg" data-av-diagram="1" data-graph-id="G">
    <g class="av-edges"><g data-edge="e" data-from="a" data-to="b" data-directed="true"
      data-weight="1" data-start="none" data-end="arrow"/></g>
    <g class="av-nodes">
      <g class="av-node" data-vertex="a" data-title="A &amp; B"><rect class="av-card" x="0" y="1" width="90" height="60"/></g>
      <g class="av-node" data-vertex="b"><rect class="av-card" x="120" y="1" width="90" height="60"/></g>
    </g>
  </svg>`)
  assert.equal(native.format, exchange.svg)
  assert.ok(native.graph instanceof main.Graph)
  assert.equal(native.graph.vertices.size, 2)
  assert.equal([...native.graph.edges][0].from.title, 'A & B')
  assert.equal([...native.graph.edges][0].to.point.x, 120)
  const { graph } = await io.read('digraph { a -> b }')
  assert.ok(graph instanceof main.Graph)
  for (const id of ['graphml', 'yworks', 'drawio', 'dot', 'plantuml', 'tikz']) {
    const file = await io.write(graph, id)
    const result = exchange.diagramImport(await registry.read(file.text))
    assert.equal(result.format.id, id)
    assert.equal(result.graph.vertices.size, 2)
    assert.equal(result.graph.edges.size, 1)
  }
}
for (const name of ['Diagram', 'DiagramEditor', 'GraphNavigator', 'perspective', 'spherePoint', 'layoutDag', 'layoutLayered', 'ContextMenu', 'DiagramViewport', 'Graph', 'Vertex', 'Edge', 'VertexEmitter']) {
  for (const entry of [esm, cjs, browser.diagrams]) assert.equal(typeof entry[name], 'function')
}
for (const entry of [esm, cjs, browser.diagrams]) {
  for (const method of ['arrangeLayered', 'arrangeDag', 'addNode', 'connect', 'canConnect', 'disconnect',
    'enableDragging', 'enableEditing', 'enableOrbit', 'mountControls', 'branch', 'positionOf', 'setPositions',
    'toSVG', 'exportSVG', 'setHighlight', 'clearHighlight', 'refreshNavigation', 'reveal']) {
    assert.equal(typeof entry.Diagram.prototype[method], 'function')
  }
}
for (const file of ['index.html', 'map.ts', 'map.css', 'network.ts', 'network.css', 'ports.ts', 'ports.css',
  'loop.ts', 'loop.css', 'exchange.ts', 'exchange.html', 'exchange.css',
  'selection.ts', 'selectionActions.ts', 'workflow.ts', 'workflow.css']) {
  await access('examples/' + file)
}
