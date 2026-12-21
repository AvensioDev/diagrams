import { defineConfig } from 'vitest/config'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import dts from 'vite-plugin-dts'

export default defineConfig(({ command, mode }) => {
  if (command === 'serve') return {
    root: mode === 'test' ? undefined : fileURLToPath(new URL('./examples', import.meta.url)),
    resolve: { alias: {
      '@avensio/diagrams/io': fileURLToPath(new URL('./src/io/index.ts', import.meta.url)),
      '@avensio/diagrams': fileURLToPath(new URL('./src/index.ts', import.meta.url)),
    } },
  }
  const io = mode === 'io' || mode === 'io-iife'
  const standalone = mode.endsWith('iife')
  const primary = !standalone && !io
  const name = io ? 'io' : 'diagrams'
  return {
    plugins: [
      primary && dts({ insertTypesEntry: true, include: ['src'] }),
      // Graph is our only runtime dependency. Its reports include the transitive
      // browser dependencies even when Vite resolves symlinks outside node_modules.
      standalone && {
        name: 'diagrams:graph-licenses',
        async generateBundle() {
          const entry = import.meta.resolve('@avensio/graph')
          const manifest = JSON.parse(await readFile(new URL('../package.json', entry), 'utf8'))
          const license = await readFile(new URL('../LICENSE', entry), 'utf8')
          const report = await readFile(new URL(io ? 'io-licenses.md' : 'graph-licenses.md', entry), 'utf8')
          this.emitFile({
            type: 'asset',
            fileName: `${name}-licenses.md`,
            source: `${report.trimEnd()}\n\n## ${manifest.name} - ${manifest.version} (${manifest.license})\n\n${license}`,
          })
        },
      },
    ],
    build: {
      emptyOutDir: primary,
      rollupOptions: {
        external: standalone ? (io ? ['@avensio/graph'] : []) : ['@avensio/graph', '@avensio/graph/io'],
        output: {
          globals: { '@avensio/graph': 'diagrams' },
          charset: standalone ? 'ascii' : 'utf8',
        },
      },
      target: 'es2020',
      minify: standalone,
      lib: {
        entry: io ? 'src/io/index.ts' : 'src/index.ts',
        name: io ? 'diagramsIO' : 'diagrams',
        formats: standalone ? ['iife'] : ['es', 'cjs'],
        fileName: format => format === 'cjs' ? `${name}.cjs` : `${name}.${format}.js`,
      },
    },
  }
})
