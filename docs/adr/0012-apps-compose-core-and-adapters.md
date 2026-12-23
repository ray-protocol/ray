# Apps compose core and adapters, and never call each other

Ray's code is in layers, and each layer imports only the layers below it:

```
packages/db  ←  packages/core  ←  packages/evm · packages/stellar · packages/circle  ←  apps/app · apps/facilitator
```

- `@rayprotocol/db` holds the D1 tables and the migrations that drizzle-kit writes. It has no logic.
- `@rayprotocol/core` holds the business logic: chains, Wallet IDs, Receiving addresses, Owners and their API keys, sign-in, payment admission and Withdrawals. Each area is a service made by a `create<Name>Service(deps)` factory. Core also defines the ports, the types of what it needs from the world outside: `Settlement`, `EvmChainClient`, `StellarClient` and `CctpAttestations`. Core is the only package that reads and writes the tables.
- An adapter implements one port for one outside system: `@rayprotocol/evm` (viem and x402 settlement), `@rayprotocol/stellar` (Stellar RPC) and `@rayprotocol/circle` (Iris). It is the only place where that system's SDK or HTTP calls appear.
- An app composes core with adapters for its ways in: server functions, pages and the Relayer's Durable Object (`apps/app`), or x402 over HTTP (`apps/facilitator`). An app composes in its composition files (`src/server/ray.ts` and `src/server/relayer.ts`, or `src/ray.ts`) and stays thin around them.

An app never calls another app. The app and the Facilitator share data through one D1 database (ADR 0014), not through HTTP. `.dependency-cruiser.mjs` enforces the layers and the package entry points, and `vp run lint:boundaries` runs it in CI. The lint forbids `fetch`, `@rayprotocol/db/schema`, `@stellar/stellar-sdk` and `@x402/evm` in app code.

`@rayprotocol/x402` is the Seller's SDK. It sits on core and keeps its public exports.

## Considered Options

- **The website calls the Facilitator's routes, and the relayer holds its own logic:** we did this, and dropped it. Sign-in, API keys and Unified Wallets were HTTP routes on the Facilitator that only the website used, with CORS and a bearer token between them. The Withdrawal steps lived in the relayer's command-line script, where nothing else could use or test them. Each app grew its own copy of chain constants.
- **One barrel `index.ts` per package:** rejected. A barrel hides which part of a package a caller needs. Each package has one entry point per concern, such as `@rayprotocol/core/owners`.

## Consequences

- A second way in, such as an MCP server or a scheduled Worker, composes the same services and adds no new logic.
- Core's tests run in Node against SQLite (`node:sqlite`), with the same migrations as D1. The withdrawal service is tested with fake ports.
- The no-cycles rule allows cycles through TanStack Router's generated `routeTree.gen.ts`. That file imports the router's type back with `import type`, so the cycle doesn't exist at runtime.
- dependency-cruiser parses with swc, because it can't read the API of TypeScript 7.
