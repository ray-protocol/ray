# Payments are read from USDC Transfer logs into D1, a few block ranges at a time

The website shows each Unified Wallet's balance and payments from the chains, so they are right whatever facilitator settled a payment. The balance is USDC `balanceOf` on each chain, read on every page load. The payments are USDC `Transfer` logs whose `to` is the Receiving address.

Public RPCs limit `eth_getLogs` to a small block range: 200 blocks on `sepolia.base.org`, 50,000 on Base Sepolia's publicnode, 10,000 on Arc testnet, 10,000,000 on Arbitrum Sepolia. A Unified Wallet's history can't be read again on each page load. Core's activity service keeps what it has read in D1 instead:

- `payments` holds one row per Transfer log, keyed by chain, transaction hash and log index.
- `payment_scans` holds, for each chain and Receiving address, the last block read.

On each read, the service asks each chain for its head, then reads up to `maxRangesPerRead` ranges of `maxBlockRange` blocks from the last block read. Both numbers belong to the RPC, so the app sets them per chain next to the RPC URL. The first read of a Receiving address starts at the chain's `paymentsFromBlock`, the block at 2026-12-18 16:00 UTC, just before the current RayFactory address existed. No Receiving address was known before then. Each read goes 64 blocks back over what it read last time, and replaces the payments in those blocks, so a payment that a reorg took out goes away. If a range fails, the ranges before it are kept and the rest are read next time. A chain that doesn't answer is shown as such, and its saved payments stay.

The wallet page asks again every 15 seconds, or every 2 seconds while a chain is behind its head, so a new payment shows up without a reload.

## Considered Options

- **Read the whole history on every page load:** rejected. Base Sepolia through `sepolia.base.org` would need one call per 200 blocks, about 216 calls a day of history.
- **A block explorer's API (Blockscout, Etherscan):** rejected. Arbitrum Sepolia's Blockscout is behind a bot challenge, Etherscan's free plan no longer covers Base, and each explorer answers in its own shape. The logs come from the same RPCs the rest of Ray uses.
- **A scheduled Worker that reads every Receiving address:** rejected for now. It adds a Cron Trigger and reads addresses nobody looks at. The page-load read can move to a schedule later without a change to the tables.

## Consequences

- A new Receiving address catches up from `paymentsFromBlock` a few ranges per read. On Arc testnet, at 3 ranges of 10,000 blocks, that is about 4 hours of blocks per read.
- The app's RPCs must serve `eth_getLogs` over the ranges set in `apps/app/src/server/ray.ts`. A smaller limit makes every read of that chain fail.
- A transfer out of the Receiving address, such as a Withdrawal, changes the balance but isn't a payment.
- The page shows the 100 newest payments.
