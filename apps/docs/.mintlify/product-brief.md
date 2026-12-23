# Product brief

## Description

Ray lets a Seller with only a Stellar wallet take x402 payments in USDC on EVM chains and on Stellar, into one Unified Wallet, and then move the money to Stellar with one signature. Ray never holds the money.

## Primary audience

A developer who runs, or is about to run, an x402 server in TypeScript and keeps the money on Stellar. They arrive from the app's "Code for your x402 server" section, from the README's "Try it on testnet", or from npm. They know x402 and the stock `@x402/*` packages, and they do not want to learn a Ray client.

## Jobs to be done

1. Sign in at the testnet app, create a Unified Wallet and an API key, and put both in an x402 server with `accepts()` from `@rayprotocol/x402`.
2. Take a first payment on testnet from a stock x402 Buyer, and see it in the app.
3. Look up the testnet hosts, the chains, USDC and the contract addresses, to check what a Buyer pays and where.

## Motivation

Most x402 Buyers pay on Base and other EVM chains. Without Ray, a Seller on Stellar needs an EVM wallet and a Facilitator on each chain, and must bridge the money by hand. Ray gives one Receiving address per kind of chain, a Facilitator that pays the gas, and a Withdrawal to Stellar with one signature.

## Scope and vocabulary

- The site is written in the words of the repo's `GLOSSARY.md` (Seller, Buyer, Owner, Unified Wallet, Wallet ID, Receiving address, API key, Facilitator, Environment, Withdrawal, Leg).
- It does not describe the Relayer, which is not a public API (ADR 0019).
- Issue #59 holds two pages: the Quickstart and the Testnet reference. Concepts, the SDK reference, the Facilitator API, Withdraw and Examples come later (spec #51).
- Assumption: the site is hosted by Mintlify at `docs.useray.xyz`, and this folder is the docs root that the Mintlify project points at.
