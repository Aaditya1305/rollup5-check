# rollup5-check

Rollup 5 is in beta (`rollup@5.0.0-7` on npm, 10 Dec 2026) and its changelog lists about 40 breaking changes. Many of them hit the plugin interface, and some give no error at all: module ids now carry import attributes, `moduleInfo.ast` is lazy, the function form of `manualChunks` stops pulling in dependencies, sourcemaps get bigger.

`rollup5-check` reads your plugin or your `rollup.config.*` and points at each line that is affected, with the Rollup PR behind the change. It is a static check: it does not run your build and it does not need Rollup installed.

```sh
npx github:jesusborobia3/rollup5-check            # current directory
npx github:jesusborobia3/rollup5-check src --format json
```

Run on the published `rollup-plugin-dts` (`--include-dist`), it finds this in its `transform` hook:

```
dist/rollup-plugin-dts.mjs
  2833:13  warning  ASTs returned from load/transform are serialized to a binary buffer: slower, extra node properties are dropped, and unknown node types throw CANNOT_SERIALIZE_AST.
           -> return only code and map, unless the AST is plain ESTree that Rollup knows
           https://github.com/rollup/rollup/pull/6257
```

## What it checks

Every rule comes from the 5.0.0 section of the [Rollup CHANGELOG on the `rollup-5` branch](https://github.com/rollup/rollup/blob/38d16ec1f681d2eac431ed76dcddb9364b01c54b/CHANGELOG.md) (commit `38d16ec`, published as `5.0.0-7`). The rules live in [`src/rules.js`](src/rules.js), one per change.

Three levels:

- **error**: Rollup 5 throws, or the option or type is gone (`externalImportAssertions`, `useFsEvents`, `_rollupAnnotations`, spreading a lazy AST, a JSON-serialized `bundle.cache`…).
- **warning**: deprecated, or very likely affected (returning `attributes` or an `ast` from `load`/`transform`, `asset.name`, `importAttributesKey`…).
- **silent**: no error, but the output or the behaviour changes (`manualChunks` functions, `sourcemap: true` now with scopes, `assert` rendered as `with`, id suffix matching…). These need a look by hand.

It also reads `package.json` and CI:

- `peerDependencies.rollup` that does not admit 5 (npm 7+ fails with ERESOLVE),
- `engines.node`, `.nvmrc` and `node-version` in workflows below 22.22.0, the minimum for Rollup 5.

## GitHub Action

```yaml
- uses: actions/checkout@v4
- uses: jesusborobia3/rollup5-check@main
  with:
    fail-on: none      # error | warning | silent | none
    silent: 'true'     # also annotate behaviour changes
```

Findings show up as annotations on the lines of the pull request.

## Options

```
--format <text|json|github>   default text
--fail-on <error|warning|silent|none>   exit 1 at this level or above (default error)
--no-silent                   hide silent changes
--ignore <dir>                skip a directory (repeatable)
--include-tests               also scan test/, fixtures/…
--include-dist                also scan dist/, build/, out/ (e.g. a published tarball)
--no-package                  skip the package.json and CI checks
```

Silence a line with `// rollup5-check-ignore` or `// rollup5-check-ignore <rule-id>` on it or on the line above.

## Limits

- It uses regular expressions, not a parser. Matching on `id` and `.ast` can give false positives; that is why those rules are `silent` or `warning`, not `error`.
- `return { attributes }` and `return { ast }` are only reported inside `load` and `transform` hooks, found by position in the file. A helper called from those hooks is not followed.
- The rules follow the beta. When a new beta changes the changelog, the rules are updated and the commit is noted in `src/rules.js`.
- Vite 8 bundles with Rolldown, not Rollup, so a Vite-only plugin may not need any of this.

## Tests

```sh
npm test
```

MIT licence. Not affiliated with the Rollup project.
