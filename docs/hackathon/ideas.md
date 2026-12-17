# INSPIRATION & IDEAS

Need a spark? Here are directions built around what shipped on Stellar in 2026 alongside zero-knowledge (ZK) privacy primitives, from **mild** (a focused weekend build) to **wild** (an ambitious moonshot). Stellar's strength is real-world money movement, so many of these lean toward payments, identity, agents, and real-world assets—but build whatever interests you. **These are prompts, not requirements.** Build whatever you want.

# 🟢 Mild — start here, very buildable

**Price guard.** A small contract that reads two or three oracles (Reflector, RedStone, Chainlink), takes the median, and refuses stale or wildly different prices. Every lending app needs one.

**Deposit from any chain.** Add a Circle CCTP flow to an app so a user can arrive with USDC from another chain and land on Stellar in one step.

**No seed phrase, no fees.** Passkey sign-up with a smart account and sponsored transactions, wired into an app people already use.

**Paid API, your choice of dollar.** Put an endpoint behind x402 and settle it in EURC or USDT0 instead of USDC.

**Name it and prove it.** Publish a contract to Stellar Registry with a reproducible build, and show a "verified source" badge for it.

**Proof-of-balance / proof-of-funds.** Prove your account holds at least *X* USDC without revealing the exact balance. A classic "range proof" wrapped in a Stellar verifier—a perfect first ZK project.

**Age / eligibility check.** Prove you're over 18 (or in an allowed region) to access a service, without disclosing your birthdate or address.

**Private allowlist membership.** Prove you're on an approved list (an airdrop, a beta, a DAO) without revealing *which* member you are—a Merkle-membership proof verified on-chain.

**Verifiable off-chain computation.** Run a calculation off-chain (a credit score, a tax estimate, a game result) and post a succinct proof that it was done correctly, using a RISC Zero or Noir circuit + a Stellar verifier.

**Anonymous feedback / attestation.** Let verified customers or employees leave feedback that's provably from a real member of a group, without identifying who.

# 🟡 Medium — a meatier weekend project

**Agent wallet with real limits.** A smart account that lets an agent pay over x402 or MPP, but only within a daily budget and only to merchants you approve.

**Checkout for the CLI.** A Stellar CLI plugin that pays x402 and MPP endpoints from the command line.

**Put tokenized assets to work.** Billions in tokenized funds and treasuries sit on Stellar, and very little of it is used in DeFi. Build a way to borrow against one, or a clean way to exit one, using Blend, Templar, Curve or AXIS.

**Agent payments dashboard.** Public trackers don't cover x402 and MPP payments on Stellar yet. Index them and show the numbers.

**Yield router.** Move a balance between vaults and lending pools (DeFindex, Blend, Spectra) based on live rates, with clear risk labels.

**Private payment / shielded transfer.** A simple deposit-and-withdraw flow where in-pool transfer amounts and counterparties stay hidden, building on the Stellar Private Payments PoC and the Groth16 verifier.

**Confidential payroll or invoicing.** Pay a team in stablecoins where individual salaries/amounts stay private on-chain, but the employer can still prove totals to an auditor.

**Compliant private transfer with a view key.** Keep a transfer private from the public, while letting an authorized party (auditor, regulator) reconstruct details with a view key—the "selective disclosure" pattern Stellar's privacy strategy is built around.

**Private credential / reputation.** Issue a verifiable credential (KYC-passed, accredited investor, certified pro) that the holder can prove without revealing the underlying documents.

**Sealed-bid auction or vote.** Bids/votes are committed privately, then revealed or proven valid at settlement, so no one can peek or change their answer after the fact.

**Proof-of-reserves for an issuer.** A stablecoin or RWA issuer proves backing/solvency thresholds on-chain without exposing full account-level detail.

# 🟠 Spicy — ambitious, more moving parts

**Quantum-safe account.** A smart account that verifies ML-DSA signatures, new in Protocol 30.

**Confidential token implementation & wallet.** Build on the emerging Confidential Tokens library to hide balances and amounts while keeping sender/receiver addresses public—useful for B2B settlement and institutional flows. Include a browser client that generates proofs, tracks balances, and gives an auditor a view key.

**One update, whole fleet.** A contract factory that upgrades every instance at once using Protocol 28's shared executables.

**One contract, a million deposit addresses.** Use muxed contract addresses to give every user their own deposit address on a single contract.

**Compliant privacy pool with ASP integration.** A working privacy pool with Association Set Provider allow/deny lists, so legitimate users transact privately while known bad actors are excluded—the compliant-privacy sweet spot for real-world adoption.

**Private RWA settlement.** Tokenized real-world assets (treasuries, invoices, credit) that settle on Stellar with amounts and positions shielded, while preserving auditability.

**Privacy-preserving on-chain identity.** Prove ownership/validity of a real-world certificate or government ID and bind it to a Stellar address—with a nullifier for Sybil resistance—without revealing personal identifiers.

**Private DAO membership & governance.** A DAO where members prove they can vote without revealing who they are, and where the governance rules themselves can stay hidden.

# 🔴 Wild — moonshots, go nuts

**A market Stellar doesn't have yet.** A prediction market, an options venue or a collateral-backed stablecoin, with proper oracle guards.

**Pay per token.** Streaming micropayments for AI inference over MPP payment channels, metered by the second or by the token.

**Cross-chain treasury agent.** An agent that moves funds between chains over CCTP, LayerZero and Axelar under a spending policy a human sets.

**Fully shielded stablecoin wallet.** A consumer-grade wallet where everyday USDC payments are private by default, with client-side proof generation, compliant disclosure built in, and a UX an ordinary person could actually use.

**Private cross-border remittance corridor.** End-to-end: fiat on-ramp → shielded transfer across a corridor → fiat off-ramp, with amounts private throughout and compliance proofs at the edges. Stellar's real-world payment rails, made confidential.

**ZK-powered confidential DeFi.** A lending market, DEX, or yield vault on Stellar where positions and balances are private but solvency and correctness are provable.

**UTXO-style private payment system.** A from-scratch private value-transfer design (in the spirit of SDF-funded research like Moonlight) exploring a different privacy model than account-based pools.

**Proof aggregation / recursive proofs on Stellar.** Push the primitives: batch many proofs into one, or build recursive verification, to make private apps cheaper and more scalable on-chain.

**Cross-chain private bridge.** Use Stellar's BN254 compatibility (it mirrors Ethereum's precompiles) to verify proofs originating on another ecosystem, enabling private cross-chain flows.

# Already built (a lot)

These showed up many times in this year's hackathons. They can still win, but originality is judged against what already exists: shielded pools and mixers, x402 paywalls, agent registries and marketplaces, ZK KYC gates, proof-of-reserves demos, and Battleship or poker clones.

> **Remember:** these are prompts, not requirements. A sharp, working "mild" project wins hackathons all the time and beats an unfinished moonshot. Pick something you can actually ship in the time you have, document it clearly, and if you get stuck, ask in the Stellar Hacks Telegram group: [https://t.me/+xbR70co9lYU1YmQx](https://t.me/+xbR70co9lYU1YmQx)
