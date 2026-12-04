import { defineConfig } from 'vitest/config'
import dts from 'vite-plugin-dts'

export default defineConfig({
  plugins: [dts({ insertTypesEntry: true, include: ['src'] })],
  build: {
    target: 'es2020',
    minify: false,
    lib: {
      entry: 'src/index.ts',
      name: 'diagrams',
      formats: ['es', 'cjs', 'iife'],
      fileName: format => format === 'cjs' ? 'diagrams.cjs' : `diagrams.${format}.js`,
    },
  },
})
