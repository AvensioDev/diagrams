import { defineConfig } from 'vitest/config'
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
    plugins: primary ? [dts({ insertTypesEntry: true, include: ['src'] })] : [],
    build: {
      emptyOutDir: primary,
      license: mode === 'io-iife' && { fileName: 'io-licenses.md' },
      rollupOptions: {
        external: standalone ? (io ? ['@avensio/graph'] : []) : ['@avensio/graph', '@avensio/graph/io'],
        output: {
          globals: { '@avensio/graph': 'diagrams' },
          charset: standalone ? 'ascii' : 'utf8',
        },
      },
      target: 'es2020',
      minify: false,
      lib: {
        entry: io ? 'src/io/index.ts' : 'src/index.ts',
        name: io ? 'diagramsIO' : 'diagrams',
        formats: standalone ? ['iife'] : ['es', 'cjs'],
        fileName: format => format === 'cjs' ? `${name}.cjs` : `${name}.${format}.js`,
      },
    },
  }
})
