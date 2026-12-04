export default {
  plugin: ['typedoc-plugin-markdown'],
  out: 'docs/api',
  gitRevision: 'main',
  sourceLinkTemplate: 'https://github.com/AvensioDev/diagrams/blob/{gitRevision}/{path}#L{line}',
  readme: 'none',
  excludePrivate: true,
  excludeExternals: true,
}
