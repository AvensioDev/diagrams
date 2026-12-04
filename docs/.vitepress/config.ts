import { defineConfig } from 'vitepress'

export default defineConfig({
  title: '@avensio/diagrams',
  themeConfig: { nav: [{ text: 'Examples', link: '/examples' }, { text: 'API', link: '/api/README' }] },
})
