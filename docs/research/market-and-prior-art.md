# Market and prior art: agentic payments on Stellar

Research behind [Ray](../ray.md), done Dec 15, 2026 for Stellar Hacks: Full Orbit. Rules and judging: [details.md](../hackathon/details.md).

## What judges want

- **Agentic payments is one of SDF's three 2026 product priorities**, next to privacy and security. SDF shipped the x402 SDK, shipped an MPP SDK within a week of Stripe and Tempo's launch, and ran its first agentic payments hackathon (591 hackers, 288 submissions). [Q1 2026 report](https://stellar.org/blog/foundation-news/q1-2026-execution-at-network-scale)
- **SDF wants x402 to grow.** It joined the x402 Foundation with a board seat. [Q2 2026 report](https://stellar.org/blog/foundation-news/q2-2026-what-stellar-was-built-for-has-arrived)
- **Stellar's agent payment volume is still tiny, so projects that bring demand matter.** The Rail402 Explorer counts 3,258 x402 payments on Stellar mainnet in total, and 3 to 14 per day from Nov 15 to Dec 13, 2026. [Rail402 Explorer](https://explorer.rail402.dev/) Across all chains the trailing week averaged about 6.4k paying agents a day and $65k of daily volume. [x402stats](https://x402stats.io/)
- **SDF is moving from "assets onchain" to distribution.** It wants real users and local markets, and its developer growth is concentrated in Nigeria, India, Turkey and Brazil. [Q2 2026 report](https://stellar.org/blog/foundation-news/q2-2026-what-stellar-was-built-for-has-arrived) · [Q3 2026 report](https://stellar.org/blog/foundation-news/q3-2026-the-rail-put-to-work)
- **SDF's own builders are experimenting with payment channels and agent tooling.** Frontier Lab published x402 Stellar Channels, an MPP channel chat demo, Quarterly Ascension (agents paying over MPP), Polly Wallet (AI-written smart-account policies) and walleterm (agent signing). [Frontier Lab projects](https://stellar.org/frontier/projects/)
- **SCF already funds the x402 infrastructure layer.** SCF #45 funded facilitators and discovery (Rumble Fish/Periplo, AgentSmith, Rail402) and Fermah Pay (prepaid billing). SCF #43 funded REAPP (x402 plus Soroban policy plus AP2 mandates). Another facilitator or bazaar would not be new. [Rumble Fish SCF #45](https://www.rumblefish.dev/blog/post/rumble-fish-grant-stellar-x402-facilitator/) · [lumenloop ecosystem DB](https://github.com/lumenloop/stellar-ecosystem-db)
- **The judging rules and organizer notes:** only verifiable behavior counts, ties go to Working product, and x402 paywalls and agent registries or marketplaces are already saturated. [details.md](../hackathon/details.md) · [ideas.md](../hackathon/ideas.md)

## Prior art scanned

**Stellar, official and SDF-run**

- Stellar Hacks: Agents (Mar 30 to Apr 13, 2026; sponsors SDF, Coinbase, Stripe, OpenZeppelin): [event summary repo](https://github.com/MartinPuli/stellarHackaton). The DoraHacks BUIDL gallery returned a human-verification wall (HTTP 405), so I could not read the winner list. I used public GitHub repos from that event instead.
- Frontier Lab: [x402 Stellar Channels](https://stellar.org/frontier/projects/x402-stellar-channels/), [MPP Channel Demo](https://stellar.org/frontier/projects/mpp-channel-demo/) (pay-per-message chat, balance ticks down as tokens stream), [Quarterly Ascension](https://stellar.org/frontier/projects/quarterly-ascension/), [Polly Wallet](https://stellar.org/frontier/projects/polly-wallet/), [walleterm](https://stellar.org/frontier/projects/walleterm/).
- [Stellar CLI plugins list](https://developers.stellar.org/docs/tools/cli/plugins-list): Soneso stellar-agent-wallet, JosueBrenes stellar-agent-pay (x402 with a spending policy), smart-account-sign.
- [Stellar CLI for Agents](https://developers.stellar.org/docs/tools/cli/agent-cli) and [Pay for APIs with x402](https://developers.stellar.org/docs/tools/cli/agent-cli/guides/pay-for-apis-x402). The docs say the `stellar` binary has no x402 command, that there is no x402 policy layer on Stellar today, and that getting USDC into an agent account is "the only hard" step.
- [x402 exact scheme on Stellar](https://github.com/x402-foundation/x402/blob/main/specs/schemes/exact/scheme_exact_stellar.md): facilitators must reject `sorobanCredentialsAddressWithDelegates` (CAP-71 delegated auth) credentials.

**Stellar, community** (notable entries)

- Agent wallets and policy: [Beaver402](https://github.com/emirykl/Beaver402) (two-party proof of intent, on mainnet since Oct 2026), [Soneso stellar-agent-wallet](https://github.com/Soneso/stellar-agent-wallet) (CLI plus MCP, policies, approvals, x402, MPP charge, smart accounts), [Agent-Paywall-Router](https://github.com/mokwathedeveloper/Agent-Paywall-Router), [PennyAgent](https://www.pennyagent.ai/), REAPP (SCF #43), Sly.
- Orchestration and seller tooling: [Tollway](https://github.com/vegaforge/tollway) (x402 and MPP router, budgets, channel lifecycle), [kikis-app](https://github.com/mercyyaks80/kikis-app), [Tallybook](https://github.com/Tallybook-Org/tallybook), [Accensa](https://github.com/olatecki/accensa-contracts) (receipts, refund vault), [Nirium](https://github.com/nirium-protocol/nirium), [Fermah Pay](https://github.com/fermah-xyz/fermah-pay-stellar), [sorocharge-core](https://github.com/sorocharge/sorocharge-core).
- Facilitators and discovery: [Rail402](https://github.com/tolgayayci/rail402) (plus explorer), [Periplo](https://github.com/Periplo402/Periplo), AgentSmith, Blockdaemon, Vellar, [Lodestar](https://github.com/kosisochukwu1234/lodestar).
- Paid APIs and marketplaces: StellarSearch ([one of many forks](https://github.com/richardtanimu3/Stellar-searchss)), [agent-bazaar](https://github.com/Allen-Saji/agent-bazaar), [stellarmind](https://github.com/Flamki/stellarmind), [Query402](https://github.com/chidii/Query402), [agent-pass](https://github.com/berryxmas/agent-pass) (HackMeridian), PaperPay.
- Escrow and other: [Sentinel](https://github.com/Oppia-Software-Labs/sentinel) (Trustless Work escrow plus x402), [AgenticPay](https://github.com/Mekussdev/agenticpay), [malo](https://github.com/berkingurcan/malo) (agent cash-out at local providers), [VAIM-1](https://github.com/nadevrix/vaim-1) (LLM token metering spec with MPP settlement).
- Instawards, Nov 2026: Beaver402, Wasit (x402 conformance), Fonnazo (internet paid per MB), PaperPay. [Ambassador Program Nov 2026](https://stellar.org/blog/developers/stellar-ambassador-program-november-2026)

**Other chains**

- [Meridian](https://github.com/meridian-protocol/demo) (mrdn.finance): cross-chain x402 between EVM chains that settles to Base through its own facilitator with an API key. Also offers escrow and disputes.
- Escrow for agent payments: [Boson x402B](https://github.com/bosonprotocol/x402B), [AEGIS](https://github.com/im-sham/aegis-protocol/blob/main/README.md), [Surety](https://github.com/kamalbuilds/surety), Masumi on Cardano.
- Analytics: [x402scan](https://github.com/Merit-Systems/x402scan), [x402stats](https://x402stats.io/), [agenteconomy.to](https://agenteconomy.to/). None of the three shows Stellar data.
- Discovery: [CDP Bazaar](https://docs.cdp.coinbase.com/x402/bazaar). A route is listed when a payment to it settles through CDP's facilitator with the discovery extension.
- MPP: [mpp.dev guides](https://mpp.dev/) (sessions, scoped agent budgets, proxying existing APIs). The MPP registry listed 137 services, 128 of them Tempo-only. [KuCoin News](https://www.kucoin.com/news/flash/stripe-and-tempo-launch-machine-payments-protocol-for-ai-agent-transactions)
- Agents hiring humans: [RentAHuman](https://renthuman.com/), with "hundreds of thousands" of workers per [Built In](https://builtin.com/articles/what-is-rentahuman).

---

## Sources

- SDF reports: [Q1 2026](https://stellar.org/blog/foundation-news/q1-2026-execution-at-network-scale) · [Q2 2026](https://stellar.org/blog/foundation-news/q2-2026-what-stellar-was-built-for-has-arrived) · [Q3 2026](https://stellar.org/blog/foundation-news/q3-2026-the-rail-put-to-work)
- [x402 on Stellar (SDF blog)](https://stellar.org/blog/foundation-news/x402-on-stellar)
- [Stellar Ambassador Program, Nov 2026](https://stellar.org/blog/developers/stellar-ambassador-program-november-2026)
- [Frontier Lab projects](https://stellar.org/frontier/projects/)
- Stellar docs: [MPP](https://developers.stellar.org/docs/build/agentic-payments/mpp) · [MPP session guide](https://developers.stellar.org/docs/build/agentic-payments/mpp/channel-guide) · [x402 seller and agent guide](https://developers.stellar.org/docs/build/agentic-payments/x402/seller-and-agent-guide) · [CLI for Agents](https://developers.stellar.org/docs/tools/cli/agent-cli) · [Pay for APIs with x402](https://developers.stellar.org/docs/tools/cli/agent-cli/guides/pay-for-apis-x402) · [CLI plugins list](https://developers.stellar.org/docs/tools/cli/plugins-list) · [Delegate auth example](https://developers.stellar.org/docs/build/smart-contracts/example-contracts/delegate-auth) · [Cross-chain USDC with CCTP](https://developers.stellar.org/docs/tokens/cross-chain-transfers)
- [Protocol 27 Zipper upgrade guide](https://stellar.org/blog/foundation-news/stellar-zipper-protocol-27-upgrade-guide)
- [x402 exact scheme on Stellar spec](https://github.com/x402-foundation/x402/blob/main/specs/schemes/exact/scheme_exact_stellar.md)
- [one-way-channel contract](https://github.com/stellar-experimental/one-way-channel)
- x402.org facilitator `/supported`: https://x402.org/facilitator/supported (fetched Dec 15, 2026; lists `eip155:84532` and `stellar:testnet`)
- [Rail402 Explorer](https://explorer.rail402.dev/) · [x402stats](https://x402stats.io/) · [Fireblocks: Agent economy by the numbers](https://www.fireblocks.com/blog/agent-economy-numbers-x402-data) · [Chainalysis: x402 adoption](https://www.chainalysis.com/blog/x402-agentic-payments-adoption/)
- [CDP Bazaar](https://docs.cdp.coinbase.com/x402/bazaar) · [Meridian demo](https://github.com/meridian-protocol/demo) · [stellar-cctp-demo](https://github.com/ElliotFriend/stellar-cctp-demo)
- [MPP registry numbers (KuCoin News)](https://www.kucoin.com/news/flash/stripe-and-tempo-launch-machine-payments-protocol-for-ai-agent-transactions) · [mpp.dev](https://mpp.dev/)
- [lumenloop/stellar-ecosystem-db](https://github.com/lumenloop/stellar-ecosystem-db) (cloned Dec 15, 2026; 23 agent or x402 entries)
- [Rumble Fish SCF #45](https://www.rumblefish.dev/blog/post/rumble-fish-grant-stellar-x402-facilitator/)
- Prior-art repos are linked inline above.

Content from external sources was paraphrased for compliance with licensing restrictions.
