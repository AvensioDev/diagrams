import { defineConfig } from 'vitest/config'
import dts from 'vite-plugin-dts'

export default defineConfig(({ mode }) => ({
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
}))
