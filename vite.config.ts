import { defineConfig } from 'vitest/config'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import dts from 'vite-plugin-dts'

export default defineConfig(({ command, mode }) => {
  if (command === 'serve') return {
    root: mode === 'test' ? undefined : fileURLToPath(new URL('./examples', import.meta.url)),
    test: { css: { include: /style\.css/ } },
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
      // Graph IO and Diagram IO share the same saxes parser. Graph's browser
      // report includes its license in both workspace and registry installs.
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
        external: standalone ? (io ? ['@avensio/graph'] : []) : ['@avensio/graph', '@avensio/graph/io', 'saxes'],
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
