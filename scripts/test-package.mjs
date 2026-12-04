import assert from 'node:assert/strict'
import { access, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'

const manifest = JSON.parse(await readFile('package.json', 'utf8'))
for (const file of [manifest.browser, ...Object.values(manifest.exports['.'])]) await access(file)
const esm = await import(manifest.name)
const cjs = createRequire(import.meta.url)(manifest.name)
for (const entry of [esm, cjs]) assert.equal(typeof entry.Diagram, 'function')
