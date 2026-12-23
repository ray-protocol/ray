# Product brief

## Description

Ray lets a Seller with only a Stellar wallet take agentic payments in USDC on EVM chains and on Stellar, into one Unified Wallet, and then move the money to Stellar with one signature. Ray never holds the money.

## Primary audience

A developer who runs, or is about to run, an x402 server in TypeScript and keeps the money on Stellar. They arrive from the app's "Code for your x402 server" section, from the README's "Try it on testnet", or from npm. They know x402 and the stock `@x402/*` packages, and they do not want to learn a Ray client.

## Jobs to be done

1. Sign in at the testnet app, create a Unified Wallet and an API key, and put both in an x402 server with `accepts()` from `@rayprotocol/x402`.
2. Take a first payment on testnet from a stock x402 Buyer, and see it in the app.
3. Look up the testnet hosts, the chains, USDC and the contract addresses, to check what a Buyer pays and where.

## Motivation

Most x402 Buyers pay on Base and other EVM chains. Without Ray, a Seller on Stellar needs an EVM wallet and a Facilitator on each chain, and must bridge the money by hand. Ray gives one Receiving address per kind of chain, a Facilitator that pays the gas, and a Withdrawal to Stellar with one signature.

## Scope and vocabulary

- The product term is **agentic payments**, not "x402 payments", because Ray will support MPP as well as x402. Say "x402" only where the text is about that protocol, its packages or its servers and clients.

- The site is written in the words of the repo's `GLOSSARY.md` (Seller, Buyer, Owner, Unified Wallet, Wallet name, Wallet ID, Receiving address, API key, Facilitator, Environment, Withdrawal, Leg).
- It does not name the Relayer, which is not a public API (ADR 0019). Pages say that Ray carries a Withdrawal and pays its fees.
- Readers are people and AI agents. Copy follows the app's voice (ux-writing): short, front-loaded, Sentence case, contractions, numerals, and the app's own labels in bold. Pages stay short: no text that repeats another page or describes the screen. Every page is also served as Markdown, and the root has a custom `llms.txt` and `skill.md`.
- Code snippets follow docs.x402.org: full, runnable files, with Hono and Express tabs where both apply. Every snippet and every output on the site was run against the live testnet hosts and `@rayprotocol/x402` 0.1.0.
- Structure: 16 pages in the Documentation tab (Get started, Concepts, Guides, Reference), 3 in SDK, and the Facilitator API tab generated from `api-reference/openapi.yaml`. Cards have no icons, because the app uses Phosphor and Mintlify can't load it.
- Assumption: the site is hosted by Mintlify at `docs.useray.xyz`, and this folder is the docs root that the Mintlify project points at.
