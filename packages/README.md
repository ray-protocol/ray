# Packages

`apps/` holds what Ray runs. `packages/` holds the code the apps compose. The packages are in layers, and each layer imports only the layers below it ([ADR 0012](../docs/adr/0012-apps-compose-core-and-adapters.md)):

```
db  ←  core  ←  evm · stellar · circle · relayer-client  ←  apps
         ↑
        x402
```

| Package                       | Entry points                                                                                                                      | What it holds                                                                           |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `@rayprotocol/db`             | `schema`, `migrations`                                                                                                            | The D1 tables, and the migrations drizzle-kit writes for them. No logic                 |
| `@rayprotocol/core`           | `chains`, `wallets`, `legs`, `ray-factory`, `cctp`, `owners`, `sign-in`, `payments`, `activity`, `usdc`, `withdrawals`, `relayer` | The business logic, as services, and the ports that adapters implement                  |
| `@rayprotocol/evm`            | `settlement`, `chain-client`, `usdc`                                                                                              | x402 settlement, the relayer's calls and USDC reads on each EVM chain, through viem     |
| `@rayprotocol/stellar`        | `client`, `transactions`, `settlement`, `usdc`                                                                                    | The relayer's Stellar transactions, x402 settlement and USDC reads, through Stellar RPC |
| `@rayprotocol/circle`         | `iris`                                                                                                                            | Fast Transfer fees and message attestations from Circle's Iris                          |
| `@rayprotocol/relayer-client` | `client`                                                                                                                          | The website's calls to the Relayer's quote, submit and status routes                    |
| `@rayprotocol/x402`           | `.`                                                                                                                               | The Seller's SDK: `accepts()`, and the chain and address helpers                        |

## Layers

**db** holds tables only. It imports no other Ray package.

**core** is the only package that reads and writes the tables. Each area is a service made by a factory that takes its dependencies, such as `createOwnerService({ db, now, randomBytes, newId })`. A service returns a `Result`, never throws for a known failure, and takes the clock and randomness as arguments. What core needs from the world outside is a port, a type in core: `SettlementScheme` and `StellarLedger` (`payments`), `UsdcReader` and `StellarUsdcReader` (`activity`), and `EvmChainClient`, `StellarClient` and `CctpAttestations` (`withdrawals`). The port's errors are `TaggedError`s in core too, so core can match on them.

**An adapter** implements ports for one outside system, and is the only place where that system's SDK or HTTP calls appear. It imports core, and never db, another adapter or an app.

**An app** composes core with adapters in the composition files below, and stays thin around them:

| App                | Composition                                                                                                        | Way in                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `apps/app`         | [`src/server/ray.ts`](../apps/app/src/server/ray.ts), [`src/server/relayer.ts`](../apps/app/src/server/relayer.ts) | TanStack Start server functions and pages, and the `WithdrawalRelay` Durable Object's alarm |
| `apps/facilitator` | [`src/ray.ts`](../apps/facilitator/src/ray.ts)                                                                     | x402 over HTTP (Hono)                                                                       |
| `apps/relayer`     | [`src/ray.ts`](../apps/relayer/src/ray.ts), [`bin/withdraw.ts`](../apps/relayer/bin/withdraw.ts)                   | HTTP (Hono) with a Durable Object, and a command line                                       |

An app never calls another app, never reads the tables, and never calls `fetch`. The Withdraw page calls the Relayer through the app's own server functions ([ADR 0019](../docs/adr/0019-the-relayer-is-part-of-the-app.md)). The Relayer Worker and `@rayprotocol/relayer-client` stay until the app also carries EVM Legs, and nothing in the app calls them. The app and the Facilitator share data through one D1 database ([ADR 0014](../docs/adr/0014-owners-live-in-one-d1-database.md)). Put new logic in core, and new outside calls in an adapter.

## Module structure

```
packages/
  <name>/
    owners.ts    ← an entry point (public). Import it from outside.
    sign-in.ts   ← another entry point. A package can have several.
    lib/         ← the implementation, private to the package.
    tests/       ← tests and fixtures, private to the package.
```

A package's root files are its entry points. Its `package.json` `exports` lists them as TypeScript source (`"./owners": "./owners.ts"`), so a workspace import such as `@rayprotocol/core/owners` resolves to the entry point itself. Give each concern its own entry point, not one barrel `index.ts`. `@rayprotocol/x402` is the exception: its `index.ts` is the API that Sellers install.

- **Entry points only.** Code outside a package imports only the package's root files.
- **Freedom inside a package.** A package's own files import each other freely.
- **Tests go through entry points.** Files in `<package>/tests/` import entry points and their own fixtures, never a `lib/`.
- **No cycles,** except through TanStack Router's generated `routeTree.gen.ts`.

Apps keep the layout of their framework (`src/`, `test/`, `bin/`).

## Checks

```sh
vp run lint:boundaries   # dependency-cruiser: the layers, entry points and cycles
vp check                 # the lint forbids fetch, @rayprotocol/db/schema and network SDKs in apps
```

dependency-cruiser parses with swc, because it can't read the API of TypeScript 7. If it reports `0 modules cruised`, it found no parser and the check proved nothing.

## Tests

Tests import Vitest from `vite-plus/test`. The root `vp test` runs `packages/*/tests/**/*.test.ts` in Node. Core's Owner tests run against SQLite (`node:sqlite`) with the real migrations, its withdrawal tests use fake ports, and its activity tests use both: SQLite, a fake `UsdcReader` per EVM chain and a fake `StellarUsdcReader`. The Facilitator's, the Relayer's and the app's tests run in the Workers runtime with a D1 database (`vp -C apps/facilitator test`, `vp -C apps/relayer test`, `vp -C apps/app test`). The app's tests call the plain functions in `src/server/withdrawing.ts` and the `WithdrawalRelay` Durable Object, with the Relayer's fake EVM and Stellar clients. The Relayer's tests use the real Hono app, D1 and Iris adapter with fake EVM and Stellar clients, and its Durable Object runs its real alarm.

Two files are read from outside TypeScript. Foundry and the Rust tests read [`test-vectors.json`](../test-vectors.json) at the root (ADR 0006), and `vp run factory-address` writes `packages/core/lib/ray-factory.json` through `fs_permissions` in `contracts/evm/foundry.toml`. Import the address from `@rayprotocol/core/ray-factory`.

## Database

After a change to `packages/db/lib/schema.ts`, write the next migration and commit it, then bring the local database up to date:

```sh
vp -C packages/db run generate --name <what-changed>
vp run db:migrate:local
```

Both Workers keep local state in `.cloudflare/state` at the root and bind the same local D1 database, so the app and the Facilitator see the same Owners in `cf dev`.
