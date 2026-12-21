## Writing for humans

When speaking directly to a human (and, ideally, when composing text that a human might read along the way), use language that is `80% of the way to ASD-STE100`. Make sure this only applies to the text that is actually read by a human, not to internal code, comments, or other artifacts. The goal is to make the text clear and unambiguous for a human reader, while still being concise and efficient. Do not apply this text towards customer-facing content, which has its own style guide.

## Code

Every check that CI runs is in `.github/workflows/ci.yml`. `vp run ready` runs the TypeScript ones.

`apps/` holds what Ray runs, and `packages/` the layers the apps compose: `db` (tables), `core` (all business logic and its ports) and adapters (`evm`, `stellar`, `circle`). Apps never call each other and never call `fetch`. Read `packages/README.md` before you add logic, a package, or an import across packages.

TypeScript follows the `functional-typescript` skill. `vp check` enforces most of its rules, set in the `lint` block of `vite.config.ts`. `/functional-typescript` sweeps a path into that style, and `/adopt-better-result` moves error handling onto `Result`.

Write code with no comments: names, types and tests say what the code does, and a decision goes in an ADR. `vp run lint:comments` holds each file to its count in `comment-baseline.json`, which only goes down. `/delete-comment` clears old comments.

Solidity dependencies come from Soldeer, never git submodules: add them under `[dependencies]` in `contracts/evm/foundry.toml`, run `forge soldeer install` there, and commit `soldeer.lock`. The remappings in `foundry.toml` are written by hand.

`test-vectors.json` holds the cases that the TypeScript, Solidity and Rust code must agree on (ADR 0006). `@rayprotocol/core` generates it with `vp run test-vectors`; commit it after any change to a derivation. Changing what reaches RayFactory's bytecode moves RayFactory and every Receiving address (ADR 0005). Then run `vp run factory-address` (it needs Foundry), work the spike case in `packages/core/tests/wallets.test.ts` out again with `cast` (ADR 0006), and commit that test with `packages/core/lib/ray-factory.json` and `test-vectors.json`.

## Interface copy

When you write or edit interface text, charts or screens in this project:

- A heading says what the section is. No eyebrow label above it, no `01 //` numbering unless the order is real, no subtitle that repeats the heading, and no boilerplate footnote under a CTA or form ("No credit card required", "No spam").
- Never describe what is already visible: no "Click the button below", "This chart shows", "(updates in real time)".
- Badges, status dots and "Live" labels render from real state, or they are not there.
- No colored stripe on one edge of a card or panel for emphasis. A stripe that marks a real state stays.
- No decorative emoji, and no icon in a tinted square beside every item.
- Links and buttons: no `→` or arrow icon after the text, and no "Click here", "Learn more" or "Submit". Name the destination or the result.
- Edges line up: one text line per row of items, icons on one column, trailing items on one edge. Fix the container's padding, not a single item.
- Charts and KPIs: the title names the measure, not the chart type. No reading instructions, no legend where a direct label fits, hairline gridlines, and at most one line of context on a KPI card.
- Errors and empty states say what happened and what to do next, without "Oops" or an apology.
- No filler words: "seamless", "robust", "empower", "effortlessly". No em dashes: end the sentence or use a comma. Never invent a number, a customer count or a testimonial.
- Write strings with the `ux-writing` skill. A button is the verb and the thing, a destructive dialog names the thing and its button repeats the title's verb, a toast puts the thing before a past-tense verb, and a waiting label ends in `…`. Use Sentence case and numerals. `ux-writing.json` holds one word per concept and the names that keep their capitals. Check with `node .agents/skills/ux-writing/scripts/check-ux-writing.mjs apps/app/src`.

## Pull requests

A PR's title and every commit message are [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/), such as `feat(x402): get paid on three chains` or `fix(facilitator): reject a payTo of another Owner`. The type is one of `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `build`, `ci` and `chore`, and the scope is the package or area (`x402`, `facilitator`, `relayer`, `contracts`, `examples`). Add `!` after the scope for a breaking change. PRs merge by squash. GitHub titles the squash commit with the PR title and lists the PR's commits in its body, so never set the merge message by hand: fix the PR title instead. Before every `git push`, check that each commit being pushed (`git log @{upstream}..HEAD`) is a Conventional Commit, and reword any that isn't while it is still unpushed.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `ray-protocol/ray` (via the `gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-label vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Running Scripts

Run TypeScript and JavaScript files with `vpx <file>`, for example `vpx ./scripts/seed.ts --dry-run`. It handles enums, decorators, JSX, and tsconfig `paths`, so do not add `tsx` or `ts-node` to run scripts. `vpx --watch <file>` reruns the file when a file it uses changes, in place of `tsx watch`. `vp node <file>` runs plain Node.js.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+
release. Add a tool name to select part of the graph. For example, run
`vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use
`vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->
