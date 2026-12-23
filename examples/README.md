# Examples

A Seller's paid API and a Buyer, which together run day-1 check 4: a payment through Ray's Facilitator to a Receiving address with no code, on each of the three testnets. The saved run is in [`buyer/results/payments.json`](buyer/results/payments.json).

| Folder                 | Party  | What it uses                                                                                                                  |
| ---------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------- |
| [`paid-api`](paid-api) | Seller | `@x402/hono` and a stock `HTTPFacilitatorClient`, with `accepts()` from `@rayprotocol/x402`                                   |
| [`buyer`](buyer)       | Buyer  | `@x402/fetch`, `@x402/evm` and `@x402/stellar` only, plus viem and `@stellar/stellar-sdk` to check the chain before and after |

## Run it

1. Fund the accounts. The wizard creates a Facilitator key and a Buyer key if they are missing, then walks you through the faucets and waits for each balance:

   ```sh
   examples/fund-testnets.sh
   ```

2. Create the local database, then start the Facilitator and the website. `apps/facilitator/.dev.vars` holds the Facilitator's key, and `apps/app/.dev.vars` holds `SEP10_SIGNING_KEY` and `SESSION_SECRET`. Both Workers use the same local D1 database:

   ```sh
   vp run db:migrate:local
   cd apps/facilitator && vp run dev
   cd apps/app && vp run dev
   ```

3. Open http://localhost:5173, connect a Stellar wallet on testnet and sign the SEP-10 challenge. Create a Unified Wallet and an API key, and put them in `examples/paid-api/.env` as `WALLET_ID` and `RAY_API_KEY` (see `paid-api/.env.example`). `.env.example` sets `FACILITATOR_URL` to the testnet Facilitator, `https://testnet-facilitator.useray.xyz`. To use the Facilitator on your computer, set `FACILITATOR_URL=http://localhost:8787`.

4. Start the paid API, then pay it from the Buyer on every chain, or on the ones named with `--chain`:

   ```sh
   cd examples/paid-api && vp run start
   cd examples/buyer && vp run buy
   cd examples/buyer && vp run buy --chain arc-testnet
   ```

The Buyer checks that the Receiving address has no code before it pays, and that its USDC balance rose by the price after the settlement. It stops at the first chain that fails. `--allow-code` pays a Receiving address that a Withdrawal already deployed, and `--out` saves the payments to another file, relative to `examples/buyer`. `PRICE` in `paid-api/.env` changes the price of `/weather` from `$0.01`.

## Pay on Stellar through x402.org's facilitator

Ray's Facilitator settles Stellar payments too, and the paid API can also use x402.org's facilitator, with no API key. Put the Buyer's Stellar secret key in `buyer/.env` as `BUYER_STELLAR_SECRET`. That account needs a USDC trustline and USDC, but no XLM for fees. Then:

```sh
cd examples/paid-api && FACILITATOR=x402.org vp run start
cd examples/buyer && vp run buy --chain stellar-testnet --out results/stellar-x402-org.json
```

The first USDC sent to a Stellar Receiving address creates its USDC balance entry, which cost 3.6 XLM in fees on Dec 22, 2026 ([ADR 0018](../docs/adr/0018-stellar-payments-are-written-by-rays-facilitator.md)). Ray's Facilitator pays it. x402.org's facilitator refuses that payment with `invalid_exact_stellar_payload_fee_exceeds_maximum`. Send any USDC amount to the address once from a funded account first (see [`docs/recorded-runs.md`](../docs/recorded-runs.md)).

To withdraw what the Buyer paid, use the Withdraw page of the app.
