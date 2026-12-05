# @angx/ng-typed-routes

## 2.0.0

### Major Changes

- The package is now published as `@angx/ng-typed-routes`, under the `@angx` organization alongside the other `@angx/*` Angular packages. The unscoped `ng-typed-routes` is no longer on npm.
  
  What this means if you are upgrading:
  
  - Reinstall under the new name: `npm i @angx/ng-typed-routes` (or `ng add @angx/ng-typed-routes`).
  - Re-run `ng-typed-routes generate`. The generator's default import specifier changed, so your `routes.gen.ts` now imports `route`/`meta` from `@angx/ng-typed-routes`. Until you regenerate, `ng-typed-routes check` reports the file as stale — that is the intended signal, not a bug. If you pin the specifier yourself with `--import-from`, nothing changes.
  - Update the import in your own code wherever you pull in `TypedRouter`, `TypedLinkDirective`, `injectParams`, `injectQuery`, `injectData`, `defineRoutes` or `typedRoutes`.
  
  The CLI command is still `ng-typed-routes`, and the config file is still `ng-typed-routes.config.json`, so your npm scripts and any existing config keep working untouched.
  
  Also fixed: the published `types` field pointed at a path that did not exist inside the tarball (`./dist/types/...` rather than `./types/...`). TypeScript resolved the package through `exports` or `typings` instead, so most setups were unaffected, but a consumer on the legacy `node` module resolution would have found no types at all.

## 1.1.0

### Minor Changes

- Fixes four ways the generated routes file could be wrong, and updates the toolchain to Angular 22.3.
  
  - A query param whose name is not a plain identifier (`'per-page'`) produced a `routes.gen.ts` that did not parse, because the emitted runtime codec left the key unquoted. The key is now quoted.
  - A `data` or `query` type that mentioned a named type from the TypeScript lib (`Date`, `Set<string>`) was expanded into its individual members, which also dragged in helper type names that nothing imports in the generated file. Such a type is now printed by name, so `data: { at: Date }` stays `Date`.
  - A type declared in your own code or in a package can never be referenced from the generated file, since nothing imports it there. It is now emitted as `unknown` with a warning naming the type, instead of a name that fails to compile and takes every other typed route down with it.
  - `path()` did not encode `(` and `)` in param values, but those delimit named-outlet groups in Angular URLs: `navigate(route, { id: 'a(b' })` threw, and `'a)b'` silently navigated to the truncated URL. Param values are now encoded the way Angular's own URL serializer encodes them.
  
  In zero-codegen mode, `TypedTree` now derives the same property keys that `typedRoutes()` creates at runtime. Previously a segment containing `_` or `.`, or one named after a route member such as `pattern`, produced a key the type claimed existed but the runtime did not have, so the code compiled and then failed. If you use `defineRoutes()`/`typedRoutes()` with such a segment, the compiler will now point at the real key.
  
  The generator also warns when a route has neither `path` nor `matcher`, a configuration Angular rejects at runtime.
