import { defineConfig } from 'vitepress'

export default defineConfig({
  title: 'Diagrams',
  head: [['link', { rel: 'icon', href: 'data:,' }]],
  description: 'Interactive graph diagrams, layouts and workflow cards for the browser.',
  themeConfig: {
    nav: [{ text: 'Diagrams', link: '/' }],
    sidebar: [
      {
        text: 'Getting Started',
        items: [
          { text: 'Overview', link: '/' },
          { text: 'API Reference', link: '/api' },
          { text: 'Typed API (TypeDoc)', link: '/api/README' },
        ],
      },
      {
        text: 'Guides',
        items: [
          { text: 'Subdiagrams & Views', link: '/views' },
          { text: 'Graph Layouts', link: '/layouts' },
          { text: 'Editing & Schemas', link: '/editing' },
          { text: 'Import & Export', link: '/io' },
          { text: 'Controls & 3D', link: '/spatial' },
          { text: 'Examples', link: '/examples' },
        ],
      },
      {
        text: 'Project',
        items: [
          { text: 'Development Workflow', link: '/development' },
          { text: 'Changelog', link: '/CHANGELOG' },
        ],
      },
    ],
  },
})
