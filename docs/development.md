# Build and release

The package has its own Git repository and npm publish workflow. The Avensio workspace records its commit as a submodule. Use pnpm 10.20.0 in the standalone checkout.

```sh
pnpm install --frozen-lockfile
pnpm run typecheck
pnpm lint
pnpm build
pnpm test
pnpm docs:build
pnpm pack --pack-destination /tmp
```

The build produces ES modules, CommonJS, a browser global named `diagrams`, TypeScript declarations and the default SVG stylesheet embedded in the bundles. The tarball also includes the two runnable examples.

## Release order

Graph 1.0.0 is already on npm. Publish `@avensio/diagrams@1.0.0` first and `@avensio/mindmap@1.1.0` second. Both package manifests use public npm semver ranges. In the monorepo the workspace override selects the local renderer for development.

For the initial manual publication, an npm maintainer with publish access to the `@avensio` scope and two-factor authentication can run `npm publish /tmp/avensio-diagrams-1.0.0.tgz --access public --registry=https://registry.npmjs.org`. Use the tarball produced by the standalone frozen install. After `pnpm view @avensio/diagrams@1.0.0 version` succeeds, publish the verified mindmap tarball in the same way.

For tag-driven publishing, put the prepared package commits on the respective GitHub repositories' `main` branches and configure npm trusted publishing for the repository and `publish.yml` workflow with publish permission. Push the signed version tag to the corresponding repository. The workflow checks the tag against package.json, checks main ancestry, validates the package and publishes its tarball. For later versions the package release script runs changelogen, updates the changelog and pushes a signed tag. The initial package versions are already set.

The documentation site builds from the parent repository. Push its pinned submodule revisions after the package commits are available from the URLs in `.gitmodules`.
