## Code

Every check that CI runs is in `.github/workflows/ci.yml`.

Write code with no comments: names, types and tests say what the code does, and a decision goes in an ADR. `npm run lint:comments` holds each file to its count in `comment-baseline.json`, which only goes down. `/delete-comment` clears old comments.

Solidity dependencies come from Soldeer, never git submodules: add them under `[dependencies]` in `contracts/evm/foundry.toml`, run `forge soldeer install` there, and commit `soldeer.lock`. The remappings in `foundry.toml` are written by hand.

`test-vectors.json` holds the cases that the TypeScript, Solidity and Rust code must agree on (ADR 0006). The SDK generates it with `npm run test-vectors`; commit it after any change to a derivation. Changing what reaches RayFactory's bytecode moves RayFactory and every Receiving address (ADR 0005). Then run `npm run factory-address`, which needs Foundry: it writes RayFactory's new address to `packages/x402/src/ray-factory.json` and regenerates the vectors. Work the spike case in `packages/x402/test/wallet.test.ts` out again with `cast` (ADR 0006), and commit all three files.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `ray-protocol/ray` (via the `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-label vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
