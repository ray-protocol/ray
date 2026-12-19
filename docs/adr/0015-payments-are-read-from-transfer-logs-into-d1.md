# Payments are read from USDC Transfer logs into D1, newest blocks first

The website shows each Unified Wallet's balance and payments from the chains, so they are right whatever facilitator settled a payment. The balance is USDC `balanceOf` on each chain, read on every page load. The payments are USDC `Transfer` logs whose `to` is the Receiving address.

Public RPCs limit `eth_getLogs` to a small block range: 200 blocks on `sepolia.base.org`, 50,000 on Base Sepolia's publicnode, 10,000 on Arc testnet, 10,000,000 on Arbitrum Sepolia. A Unified Wallet's history can't be read again on each page load. Core's activity service keeps what it has read in D1 instead:

- `payments` holds one row per Transfer log, keyed by chain, transaction hash and log index.
- `payment_scans` holds, for each chain and Receiving address, the head it last read up to (`read_to`) and the block ranges it hasn't read yet (`unread`, as JSON).

On each read, the service asks each chain for its head. It reads the new blocks first, from 64 blocks below `read_to` up to the head, newest range first, then the unread ranges, at most `maxRangesPerRead` ranges of `maxBlockRange` blocks. Both numbers belong to the RPC, so the app sets them per chain next to the RPC URL. The first read of a Receiving address treats everything from the chain's `paymentsFromBlock` as unread. That block is at 2026-12-18 16:00 UTC, just before the current RayFactory address existed, so no Receiving address was known before it. A range that fails stays unread and is read at a later read.

Because the newest blocks come first, a new payment shows on the next read even while a new Receiving address still reads its history. The wallet page asks again every 15 seconds, or every 2 seconds while a chain has unread history. The wallet list asks for balances every 15 seconds.

The service never deletes a saved payment. Reading 64 blocks again catches a log the RPC hadn't indexed yet. A load-balanced RPC can answer an empty list for blocks its log index hasn't reached, and deleting on that answer would lose a payment for good.

## Considered Options

- **Read the whole history on every page load:** rejected. Base Sepolia through `sepolia.base.org` would need one call per 200 blocks, about 216 calls a day of history.
- **Read history oldest first:** we did this, and dropped it. A new payment showed only after the scan reached it, which grows with the age of the chain's `paymentsFromBlock`.
- **Replace the saved payments in the blocks read again, to undo reorgs:** we did this, and dropped it, for the empty-answer case above.
- **A block explorer's API (Blockscout, Etherscan):** rejected. Arbitrum Sepolia's Blockscout is behind a bot challenge, Etherscan's free plan no longer covers Base, and each explorer answers in its own shape. The logs come from the same RPCs the rest of Ray uses.
- **A scheduled Worker that reads every Receiving address:** rejected for now. It adds a Cron Trigger and reads addresses nobody looks at. The page-load read can move to a schedule later without a change to the tables.

## Consequences

- A payment that a reorg takes out stays in the list. Base Sepolia and Arbitrum Sepolia reorgs past a few blocks are rare, and Arc testnet has instant finality.
- A new Receiving address fills in its history a few ranges per read. On Arc testnet, at 3 ranges of 10,000 blocks, that is about 4 hours of blocks per read, every 2 seconds while the page is open.
- The app's RPCs must serve `eth_getLogs` over the ranges set in `apps/app/src/server/ray.ts`. A smaller limit makes every read of that chain fail. A chain whose logs fail still shows its balance.
- A transfer out of the Receiving address, such as a Withdrawal, changes the balance but isn't a payment.
- The page shows the 100 newest payments.
