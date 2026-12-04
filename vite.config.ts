import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'
import dts from 'vite-plugin-dts'

export default defineConfig(({ command, mode }) => {
  if (command === 'serve' && mode !== 'test') return {
    root: fileURLToPath(new URL('./examples', import.meta.url)),
    resolve: { alias: { '@avensio/diagrams': fileURLToPath(new URL('./src/index.ts', import.meta.url)) } },
  }
  return {
    plugins: mode === 'iife' ? [] : [dts({ insertTypesEntry: true, include: ['src'] })],
    build: {
      emptyOutDir: mode !== 'iife',
      rollupOptions: { external: mode === 'iife' ? [] : ['@avensio/graph'] },
      target: 'es2020',
      minify: false,
      lib: {
        entry: 'src/index.ts',
        name: 'diagrams',
        formats: mode === 'iife' ? ['iife'] : ['es', 'cjs'],
        fileName: format => format === 'cjs' ? 'diagrams.cjs' : `diagrams.${format}.js`,
      },
    },
  }
})
