# Examples

A Seller's paid API and a Buyer, which together run day-1 check 4: a payment through Ray's Facilitator to a Receiving address with no code, on each of the three testnets. The saved run is in [`buyer/results/payments.json`](buyer/results/payments.json).

| Folder                 | Party  | What it uses                                                                      |
| ---------------------- | ------ | --------------------------------------------------------------------------------- |
| [`paid-api`](paid-api) | Seller | `@x402/hono` with `accepts()` and `createFacilitator()` from `@rayprotocol/x402`  |
| [`buyer`](buyer)       | Buyer  | `@x402/fetch` and `@x402/evm` only, plus viem to check the chain before and after |

## Run it

1. Fund the accounts. The wizard creates a Facilitator key and a Buyer key if they are missing, then walks you through the faucets and waits for each balance:

   ```sh
   examples/fund-testnets.sh
   ```

2. Start the Facilitator locally (`packages/facilitator/.dev.vars` holds its key and `SEED_TOKEN`):

   ```sh
   cd packages/facilitator && vp run dev
   ```

3. Issue an API key for the Owner, and put it in `examples/paid-api/.env` with the Wallet ID (see `paid-api/.env.example`):

   ```sh
   cd packages/facilitator && vp run seed --owner G…
   ```

4. Start the paid API, then pay it from the Buyer on every chain, or on the ones named with `--chain`:

   ```sh
   cd examples/paid-api && vp run start
   cd examples/buyer && vp run buy
   cd examples/buyer && vp run buy --chain arc-testnet
   ```

The Buyer checks that the Receiving address has no code before it pays, and that its USDC balance rose by the price after the settlement. It stops at the first chain that fails.
