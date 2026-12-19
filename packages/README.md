# Packages

`apps/` holds what Ray runs: the app (the website), the Facilitator and the relayer. `packages/` holds the code they share. Every package is a deep module: a lot of behaviour behind a small interface. [dependency-cruiser](https://github.com/sverweij/dependency-cruiser) enforces the boundaries with the rules in [`.dependency-cruiser.mjs`](../.dependency-cruiser.mjs) ([ADR 0012](../docs/adr/0012-packages-are-deep-modules-checked-by-dependency-cruiser.md)).

| Package             | Entry points                               | What it holds                                                                    |
| ------------------- | ------------------------------------------ | -------------------------------------------------------------------------------- |
| `@rayprotocol/core` | `chains`, `wallets`, `legs`, `ray-factory` | Ray's chains, Wallet IDs, Receiving addresses, Leg bodies and RayFactory address |
| `@rayprotocol/db`   | `schema`, `migrations`                     | The tables of the Facilitator's `Owner` Durable Object, and their migrations     |
| `@rayprotocol/x402` | `.`                                        | The Seller's SDK: `accepts()` and `createFacilitator()`                          |

```
packages/
  <name>/
    wallets.ts   ← an entry point (public). Import it from outside.
    chains.ts    ← another entry point. A package can have several.
    lib/         ← the implementation, private to the package.
    tests/       ← tests and fixtures, private to the package.
```

A package's root files are its entry points. Its `package.json` `exports` lists them as TypeScript source (`"./wallets": "./wallets.ts"`), not as build output. So a workspace import such as `@rayprotocol/core/wallets` resolves to the entry point itself, and dependency-cruiser can check it.

**Use small entry points, not barrels.** Give each concern its own entry point. Do not re-export a whole package from one `index.ts`. `@rayprotocol/x402` is the one exception: it is the SDK that Sellers install, so its `index.ts` is its public API.

## Rules

**Entry points only.** Code outside a package (apps, examples, root scripts, other packages) imports only the package's root files, never a file in a subfolder.

**Freedom inside a package.** A package's own files import each other freely.

**Tests go through entry points.** Files in `<package>/tests/` import entry points (of their own package or of others) and their own fixtures. They never import a package's `lib/`, not even their own.

**No cycles.** No dependency cycles anywhere. The one exception is a cycle through TanStack Router's generated `routeTree.gen.ts` (ADR 0012).

Apps and examples keep the layout of their framework (`src/`, `test/`, `bin/`). The same rules apply to them as importers.

## Run the check

```sh
vp run lint:boundaries   # dependency-cruiser over apps, packages and examples
```

dependency-cruiser parses with swc, because it can't read the API of TypeScript 7. If it reports `0 modules cruised`, it found no parser and the check proved nothing. It resolves the app's `@/` imports through `apps/app/tsconfig.json`.

## Tests

Tests import Vitest from `vite-plus/test`. The root `vp test` runs `packages/*/tests/**/*.test.ts` and the relayer's tests in Node. The Facilitator's tests run in the Workers runtime (`vp -C apps/facilitator test`), because they need its Durable Object.

Two files are read from outside TypeScript. Foundry and the Rust tests read [`test-vectors.json`](../test-vectors.json) at the root (ADR 0006), and `vp run factory-address` writes `packages/core/lib/ray-factory.json` through `fs_permissions` in `contracts/evm/foundry.toml`. dependency-cruiser doesn't see either. Don't import `lib/ray-factory.json` from another package: use `@rayprotocol/core/ray-factory`.

## Database

`@rayprotocol/db` describes the `Owner` Durable Object's tables with drizzle ([ADR 0014](../docs/adr/0014-the-owner-durable-object-migrates-before-its-first-write.md)). After a change to `lib/schema.ts`, generate the next migration and commit it:

```sh
vp -C packages/db run generate --name <what-changed>
```
