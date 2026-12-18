## Code

Every check that CI runs is in `.github/workflows/ci.yml`.

Solidity dependencies come from Soldeer, never git submodules: add them under `[dependencies]` in `contracts/evm/foundry.toml`, run `forge soldeer install` there, and commit `soldeer.lock`. The remappings in `foundry.toml` are written by hand.

`test-vectors.json` holds the cases that the TypeScript, Solidity and Rust code must agree on. The SDK generates it with `npm run test-vectors`; commit it after any change to a derivation. Any change to RayFactory's or RayAccount's source, to a dependency version, to the deployer or salt in `contracts/evm/script/DeployRayFactory.s.sol`, or to a compiler setting in `contracts/evm/foundry.toml` moves RayFactory and every Receiving address. The Foundry test then prints the new factory address: put it in `packages/x402/src/deployment.ts` and regenerate the vectors.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `ray-protocol/ray` (via the `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-label vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
