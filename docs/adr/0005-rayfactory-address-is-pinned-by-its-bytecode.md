# RayFactory's address is pinned by its bytecode

`RayFactory` is deployed through Arachnid's deterministic deployment proxy (`0x4e59b44847b379578588920cA78FbF26c0B4956C`) with salt 0. That proxy is live on every Ray chain ([build-facts.md](../research/build-facts.md#evm-chains)), so the factory has the same address everywhere, and so does every Receiving address. That address depends only on the factory's init code. So `contracts/evm/foundry.toml` pins every setting that reaches the bytecode (solc version, EVM version, optimizer and its runs, no IR, no metadata hash or CBOR metadata), and the factory has no admin. The factory's constructor deploys the one `RayAccount` that every Receiving address clones, as an ERC-1167 minimal clone, with the factory's first CREATE (nonce 1). The SDK can then compute every Receiving address offline from one constant, the factory's address.

## Considered Options

- **Pass the RayAccount address to the factory's constructor:** rejected. It changes the factory's init code on each chain unless RayAccount is first deployed at the same address everywhere, and that would be a second deterministic deployment to keep in step.
- **CreateX or another CREATE2 deployer:** rejected for now. Arachnid's proxy is the simplest one live on all three testnets, and any of them gives the same guarantee.

## Consequences

- Any change to the factory's or RayAccount's source, to a dependency version, to the deployer or salt, or to a pinned compiler setting moves `RayFactory` and every Receiving address. `npm run factory-address` runs a Foundry script that writes the new address into the SDK's `packages/x402/src/ray-factory.json`, with the deployer and salt that `DeployRayFactory` uses, and then regenerates `test-vectors.json`. Both files are committed, so the SDK's tests need only Node. CI fails when either file is stale, and a Foundry test prints the new address when the factory and `test-vectors.json` differ.
- The SDK depends on RayAccount being the factory's first CREATE. A second CREATE in the constructor before it would move every Receiving address.
- Freeze the contracts before real Unified Wallets exist.
