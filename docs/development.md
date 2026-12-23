# Development

Run `vp install` after each pull. Run `vp run db:migrate:local` once before you start a Worker, and after each new migration. The website, the Facilitator and the Relayer share one local D1 database in `.cloudflare/state`.

`vp run ready` runs each TypeScript check that CI runs. [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) has the Solidity and Rust checks too.

## Parts

| Part                                                | What it is                                                                        | Run it                                           |
| --------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------ |
| [`apps/app`](../apps/app/README.md)                 | The website. Sign-in, Unified Wallets, API keys, balances and withdrawals         | `vp run dev` in `apps/app`, port 5173            |
| [`apps/facilitator`](../apps/facilitator/README.md) | Ray's x402 Facilitator, a Cloudflare Worker                                       | `vp run dev` in `apps/facilitator`, port 8787    |
| [`apps/relayer`](../apps/relayer/README.md)         | Ray's Relayer, a Cloudflare Worker, and a command line that withdraws             | `vp run dev` in `apps/relayer`, port 8788        |
| [`examples/paid-api`](../examples/README.md)        | A Seller's paid API, with stock x402 packages and `@rayprotocol/x402`             | `vp run start` in `examples/paid-api`, port 4021 |
| [`examples/buyer`](../examples/README.md)           | A Buyer that pays the paid API, with stock x402 packages                          | `vp run buy` in `examples/buyer`                 |
| [`packages`](../packages/README.md)                 | The business logic (`core`), the tables (`db`), the adapters and the Seller's SDK | `vp test` at the root                            |
| [`contracts/evm`](../contracts/evm)                 | `RayFactory` and `RayAccount`, in Solidity with Foundry                           | `forge test` in `contracts/evm`                  |
| [`contracts/stellar`](../contracts/stellar)         | `RayRouter`, in Rust with Soroban                                                 | `cargo test` in `contracts/stellar`              |

## Environment variables

Git ignores each of these files. Put testnet keys in them only. These wizards write the keys and fund the accounts:

- [`scripts/demo/setup.sh`](../scripts/demo/setup.sh) for `vp run demo`
- [`examples/fund-testnets.sh`](../examples/fund-testnets.sh) for the examples
- [`apps/relayer/bin/fund.sh`](../apps/relayer/bin/fund.sh) for `vp run withdraw`

| File                         | Variable                                                                  | What it is                                                                      |
| ---------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `apps/facilitator/.dev.vars` | `FACILITATOR_PRIVATE_KEY`                                                 | Pays the gas of each payment. Arc gas is paid in USDC                           |
| `apps/relayer/.env`          | `RELAYER_STELLAR_SECRET`                                                  | Ray's fee account on Stellar. It pays for `withdraw` and `mint_and_forward`     |
| `apps/relayer/.env`          | `RELAYER_EVM_PRIVATE_KEY`                                                 | Pays the gas of `receiveMessage` on each chain                                  |
| `apps/relayer/.env`          | `OWNER_SECRET`                                                            | The Owner's Stellar secret key. Only `vp run demo` and `vp run withdraw` use it |
| `apps/relayer/.env`          | `BASE_SEPOLIA_RPC_URL`, `ARBITRUM_SEPOLIA_RPC_URL`, `ARC_TESTNET_RPC_URL` | Optional. Each chain's public RPC is the default                                |
| `apps/app/.dev.vars`         | `SEP10_SIGNING_KEY`, `SESSION_SECRET`                                     | Sign the SEP-10 challenges and the Owners' sessions                             |
| `apps/app/.dev.vars`         | `RELAYER_STELLAR_SECRET`, `RELAYER_EVM_PRIVATE_KEY`                       | The Relayer's keys in the app's Worker. The same keys as in `apps/relayer/.env` |
| `examples/paid-api/.env`     | `RAY_API_KEY`, `WALLET_ID`                                                | The Seller's API key and Wallet ID, from the website                            |
| `examples/paid-api/.env`     | `FACILITATOR_URL`, `PRICE`                                                | Optional. The defaults are `http://localhost:8787` and `$0.01`                  |
| `examples/buyer/.env`        | `BUYER_PRIVATE_KEY`                                                       | The Buyer's EVM key. Its account holds the USDC that the Buyer pays             |
| `examples/buyer/.env`        | `API_URL`                                                                 | Optional. The default is `http://localhost:4021/weather`                        |
| `scripts/demo/.env`          | `RAY_API_KEY`                                                             | The Owner's API key in the local database. `vp run demo` writes it              |

The Workers get their RPC URLs from `cloudflare.config.ts`. The website gets `VITE_FACILITATOR_URL` when you build it. The Withdraw page no longer calls the Relayer Worker: the Relayer runs in the app's Worker.
