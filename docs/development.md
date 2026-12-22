# Development workflow

The package has its own Git repository and npm publish workflow. The Avensio workspace records its commit as a submodule. Use the pnpm version pinned in `package.json` in the standalone checkout.

```sh
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm lint
pnpm build
pnpm test
pnpm docs:build
pnpm pack --pack-destination /tmp
```

The build produces ES modules, CommonJS, TypeScript declarations and browser globals. Load `dist/diagrams.iife.js` first and `dist/io.iife.js` for the optional `diagramsIO` global. The main bundle embeds the default SVG stylesheet. The tarball includes the runnable examples, their templates and styles. The browser bundles have separate license reports in `dist/diagrams-licenses.md` and `dist/io-licenses.md`.

The package check imports both entry points as ES modules and CommonJS and exercises the browser globals. It reads an editable SVG without a DOM and round-trips all six graph formats through each entry. Run `pnpm exec vitest run test/io*.test.ts` for the shared registry, filtered view exports and playground. File fixtures and adapter tests live in [Graph](https://docs.avensio.de/packages/graph/docs/development).

Graph supplies the converters via `@avensio/graph/io` from version 1.1.0. In the monorepo, build both packages in dependency order with `pnpm --filter @avensio/diagrams... run build`. For independent releases, publish Graph first and verify the standalone lockfile against the published package before tagging Diagrams.

## Documentation

Run `pnpm docs:dev` in the package checkout to preview the guide and the interactive examples. Run `pnpm docs:build` to regenerate the typed reference and build the standalone site. The TypeDoc entry `scripts/api.ts` groups the optional subpath under `io` and keeps existing class links stable.

The shared documentation portal builds the Diagrams guides from the submodule revision recorded in the Avensio monorepo.

## Package releases

The tag-driven workflow checks the version tag against `package.json`, verifies that the commit is on `main`, runs the package checks and publishes the tarball. The npm trusted publisher must match the Diagrams repository and its `publish.yml` workflow.
