# Product brief

## Description

Get paid in any stablecoin, on any chain. Keep the money on Stellar. Ray lets merchants and API providers accept agentic payments natively on any chain and settle them to one Stellar wallet. No extra wallets, no gas, no manual bridging. Buyers pay natively with the client they already use, with no plugin or extension.

## Primary audience

A developer who runs, or is about to run, an x402 server in TypeScript and keeps the money on Stellar. They arrive from the app's "Code for your x402 server" section, from the README's "How to run", or from npm. They know x402 and the stock `@x402/*` packages, and they do not want to learn a Ray client.

## Jobs to be done

1. Sign in at the testnet app, create a Unified Wallet and an API key, and put both in an x402 server with `accepts()` from `@rayprotocol/x402`.
2. Take a first payment on testnet from a stock x402 Buyer, and see it in the app.
3. Look up the testnet hosts, the chains, USDC and the contract addresses, to check what a Buyer pays and where.

## Motivation

Most agentic payments happen on EVM chains. A provider that accepts only Stellar misses most Buyers. To accept the rest, it needs a wallet with gas, a facilitator and a bridge on every chain. Ray replaces all three.

## Scope and vocabulary

- The product term is **agentic payments**, not "x402 payments", because Ray will support MPP as well as x402. Say "x402" only where the text is about that protocol, its packages or its servers and clients.

- The pitch (Introduction, `llms.txt`, `skill.md`, the `docs.json` description) says "merchants and API providers", names no chain, and uses no glossary term. It says what runs today in one line, and the Roadmap on Introduction holds the rest.
- The reference pages are written in the words of the repo's `GLOSSARY.md`, with "provider" in place of Seller (Provider, Buyer, Owner, Unified Wallet, Wallet name, Wallet ID, Receiving address, API key, Facilitator, Environment, Withdrawal, Leg).
- It does not name the Relayer, which is not a public API (ADR 0019). Pages say that Ray carries a Withdrawal and pays its fees.
- Readers are people and AI agents. Copy follows the app's voice (ux-writing): short, front-loaded, Sentence case, contractions, numerals, and the app's own labels in bold. Pages stay short: no text that repeats another page or describes the screen. Every page is also served as Markdown, and the root has a custom `llms.txt` and `skill.md`.
- Code snippets follow docs.x402.org: full, runnable files, with Hono and Express tabs where both apply. Every snippet and every output on the site was run against the live testnet hosts and `@rayprotocol/x402` 0.1.0. The `receivingAddress()` calls and their outputs were checked again against 0.2.0.
- Structure: 16 pages in the Documentation tab (Get started, Concepts, Guides, Reference), 3 in SDK, and the Facilitator API tab generated from `api-reference/openapi.yaml`. Cards have no icons, because the app uses Phosphor and Mintlify can't load it.
- Assumption: the site is hosted by Mintlify at `docs.useray.xyz`, and this folder is the docs root that the Mintlify project points at.
