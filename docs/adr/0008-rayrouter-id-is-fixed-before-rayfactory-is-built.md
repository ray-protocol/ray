# RayRouter's contract ID is fixed before RayFactory is built

`RayFactory`'s bytecode holds `RayRouter`'s contract ID (ADR 0002), and `RayRouter` names `RayFactory` as the recipient of every Circle message. A Soroban contract ID depends only on the network, the deploying address and a salt, never on the Wasm. So we fix the deployer (`GBHIIKBWTOTNFFBMZLRY7MT7OOXQWUAEZSXK5QX7TUVZKECXHSVVDSGF`) and salt 0 first and derive the ID from them. That ID goes into `Constants.sol`, which fixes `RayFactory`'s address (ADR 0005). That address then goes into `RayRouter` as a constant, next to Circle's MessageTransmitter, CctpForwarder and USDC. `RayRouter` has no constructor and no storage.

## Considered Options

- **Constructor arguments for RayRouter:** rejected. The values would come from input at deploy time and live in instance storage that expires unless someone extends it. Constants follow ADR 0002: a reviewer reads them in the source, and tests check that each copy matches the others.
- **Deploying RayRouter through a contract factory on Stellar:** rejected. A deployer account and a salt give the same fixed ID with nothing more to deploy.

## Consequences

- The deployer's secret key must be kept. When Stellar testnet resets, the same key and salt deploy `RayRouter` at the same ID again, so `RayFactory` and every Receiving address stay valid.
- Any change to `RayRouter`'s code needs a new salt or deployer. The ID then changes, and so do `RayFactory` and every Receiving address.
- The Wasm holds testnet addresses. Mainnet needs its own build, deployer, `RayFactory` and Receiving addresses.
- Tests in `packages/core/tests/chains.test.ts` check that the ID derived from the deployer and salt is the `RAY_ROUTER` in `Constants.sol`, and that Circle's Stellar addresses are the same in `RayRouter`, `Constants.sol` and core. A Rust test checks that `RayRouter`'s `RAY_FACTORY` is the factory in `test-vectors.json`.
