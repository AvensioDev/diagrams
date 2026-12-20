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

The build produces ES modules, CommonJS, a browser global named `diagrams`, TypeScript declarations and the default SVG stylesheet embedded in the bundles. The tarball also includes the four runnable examples and their shared selection actions.

## Documentation

Run `pnpm docs:dev` in the package checkout to preview the guide and the interactive examples. Run `pnpm docs:build` to regenerate the typed reference and build the standalone site.

The shared documentation portal builds the Diagrams guides from the submodule revision recorded in the Avensio monorepo.

## Package releases

The tag-driven workflow checks the version tag against `package.json`, verifies that the commit is on `main`, runs the package checks and publishes the tarball. The npm trusted publisher must match the Diagrams repository and its `publish.yml` workflow.
