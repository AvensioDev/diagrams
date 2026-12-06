import { defineConfig } from 'vitepress'

export default defineConfig({
  title: 'Diagrams',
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
          { text: 'Hierarchical Layouts', link: '/layouts' },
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
