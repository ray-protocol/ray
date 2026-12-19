# Packages are deep modules, and dependency-cruiser checks their boundaries

What Ray runs lives in `apps/`: the website (`apps/app`), the Facilitator and the relayer. The code that more than one of them needs lives in `packages/`. Each package is a deep module. Its root files are its entry points, and every subfolder (`lib/`, `tests/`) is private. `@rayprotocol/core` holds what every part of Ray must compute the same way: the chains, Wallet IDs, Receiving addresses, Leg bodies and RayFactory's address. `@rayprotocol/db` holds the `Owner` Durable Object's tables (ADR 0014). `@rayprotocol/x402` is the Seller's SDK, built on core.

`.dependency-cruiser.mjs` enforces the rules over `apps`, `packages` and `examples`, and `vp run lint:boundaries` runs it in CI. Packages export their TypeScript source, so a workspace import resolves to the entry point, not to build output that the check would treat as a subfolder. `packages/README.md` lists the rules.

## Considered Options

- **Keep every derivation in the SDK, as before:** rejected. The Facilitator and the relayer imported the SDK only for Wallet IDs, Receiving addresses and RayFactory's address, and the test-vector script reached into the SDK's `src/`. The SDK's public API then had to carry what Ray's own services need.
- **One barrel `index.ts` per package:** rejected. A barrel hides which part of a package a caller depends on, and it makes every import pull in the whole package. The SDK keeps its `index.ts`, because that is the API that Sellers install.

## Consequences

- The no-cycles rule allows cycles that pass through TanStack Router's generated `routeTree.gen.ts`. That file imports the router's type back with `import type`, so the cycle never exists at runtime. The file is generated again on every build, so it can't be edited. Allowing every type-only cycle would also let hand-written cycles through.
- Packages are flat: a package can't contain another package.
- dependency-cruiser parses with swc, because it can't read the API of TypeScript 7. It reads `apps/app/tsconfig.json` to resolve the app's `@/` imports.
- The SDK still re-exports `walletId`, `receivingAddress`, `RAY_CHAINS` and `RAY_FACTORY` from core, so its public API didn't change.
