import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { runInNewContext } from 'node:vm'

const manifest = JSON.parse(await readFile('package.json', 'utf8'))
for (const file of [manifest.browser, ...Object.values(manifest.exports['.'])]) await access(file)
const esm = await import(manifest.name)
const require = createRequire(import.meta.url)
const cjs = require(manifest.name)
const graphEsm = await import('@avensio/graph')
const graphCjs = require('@avensio/graph')
for (const name of ['Graph', 'Vertex', 'Edge', 'VertexEmitter']) {
  assert.equal(esm[name], graphEsm[name])
  assert.equal(cjs[name], graphCjs[name])
}
const browser = {}
runInNewContext(await readFile(manifest.browser, 'utf8'), browser)
for (const name of ['Diagram', 'DiagramEditor', 'perspective', 'spherePoint', 'layoutDag', 'layoutLayered', 'ContextMenu', 'DiagramViewport', 'Graph', 'Vertex', 'Edge', 'VertexEmitter']) {
  for (const entry of [esm, cjs, browser.diagrams]) assert.equal(typeof entry[name], 'function')
}
for (const entry of [esm, cjs, browser.diagrams]) {
  for (const method of ['arrangeLayered', 'arrangeDag', 'addNode', 'connect', 'canConnect', 'disconnect',
    'enableDragging', 'enableEditing', 'enableOrbit', 'mountControls', 'branch', 'positionOf', 'setPositions']) {
    assert.equal(typeof entry.Diagram.prototype[method], 'function')
  }
}
for (const file of ['index.html', 'map.ts', 'map.css', 'network.ts', 'network.css', 'ports.ts', 'ports.css',
  'loop.ts', 'loop.css', 'selection.ts', 'selectionActions.ts', 'workflow.ts', 'workflow.css']) {
  await access('examples/' + file)
}
