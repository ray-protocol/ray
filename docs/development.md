# Development

Run `vp install` after each pull. Run `vp run db:migrate:local` once before you start a Worker, and after each new migration. The website and the Facilitator share one local D1 database in `.cloudflare/state`.

`vp run ready` runs each TypeScript check that CI runs. [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) has the Solidity and Rust checks too.

## Parts

| Part                                                | What it is                                                                                                | Run it                                           |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| [`apps/app`](../apps/app/README.md)                 | The website and the Relayer. Sign-in, Unified Wallets, API keys, balances and withdrawals                 | `vp run dev` in `apps/app`, port 5173            |
| [`apps/facilitator`](../apps/facilitator/README.md) | Ray's x402 Facilitator, a Cloudflare Worker                                                               | `vp run dev` in `apps/facilitator`, port 8787    |
| [`apps/docs`](../apps/docs)                         | The docs site for `docs.useray.xyz`, a Mintlify project. `mint validate` and `mint broken-links` check it | `mint dev` in `apps/docs`, port 3000             |
| [`examples/paid-api`](../examples/README.md)        | A Seller's paid API, with stock x402 packages and `@rayprotocol/x402`                                     | `vp run start` in `examples/paid-api`, port 4021 |
| [`examples/buyer`](../examples/README.md)           | A Buyer that pays the paid API, with stock x402 packages                                                  | `vp run buy` in `examples/buyer`                 |
| [`packages`](../packages/README.md)                 | The business logic (`core`), the tables (`db`), the adapters and the Seller's SDK                         | `vp test` at the root                            |
| [`contracts/evm`](../contracts/evm)                 | `RayFactory` and `RayAccount`, in Solidity with Foundry                                                   | `forge test` in `contracts/evm`                  |
| [`contracts/stellar`](../contracts/stellar)         | `RayRouter`, in Rust with Soroban                                                                         | `cargo test` in `contracts/stellar`              |

## Environment variables

Git ignores each of these files. Put testnet keys in them only. [`examples/fund-testnets.sh`](../examples/fund-testnets.sh) writes the keys of the examples, the Facilitator and the website's sign-in, and funds their accounts. It doesn't write the Relayer's keys.

| File                         | Variable                              | What it is                                                                          |
| ---------------------------- | ------------------------------------- | ----------------------------------------------------------------------------------- |
| `apps/facilitator/.dev.vars` | `FACILITATOR_PRIVATE_KEY`             | Pays the gas of each payment. Arc gas is paid in USDC                               |
| `apps/facilitator/.dev.vars` | `FACILITATOR_STELLAR_SECRET`          | Sends each Stellar settlement and pays its fee in XLM                               |
| `apps/app/.dev.vars`         | `SEP10_SIGNING_KEY`, `SESSION_SECRET` | Sign the SEP-10 challenges and the Owners' sessions                                 |
| `apps/app/.dev.vars`         | `RELAYER_STELLAR_SECRET`              | The Relayer's fee account on Stellar. It pays for `withdraw` and `mint_and_forward` |
| `apps/app/.dev.vars`         | `RELAYER_EVM_PRIVATE_KEY`             | The Relayer's EVM key. It pays the gas of `receiveMessage` on each chain            |
| `examples/paid-api/.env`     | `RAY_API_KEY`, `WALLET_ID`            | The Seller's API key and Wallet ID, from the website                                |
| `examples/paid-api/.env`     | `FACILITATOR_URL`                     | The Facilitator's URL. `.env.example` has the testnet Facilitator's URL             |
| `examples/paid-api/.env`     | `PRICE`                               | Optional. The default is `$0.01`                                                    |
| `examples/buyer/.env`        | `BUYER_PRIVATE_KEY`                   | The Buyer's EVM key. Its account holds the USDC that the Buyer pays                 |
| `examples/buyer/.env`        | `API_URL`                             | Optional. The default is `http://localhost:4021/weather`                            |

The Workers get their RPC URLs from `cloudflare.config.ts`. The website gets `VITE_FACILITATOR_URL` from `apps/app/.env.development` in `vp run dev`, and from `apps/app/.env.testnet` in a testnet build. Git keeps both files. A build in a mode with no `VITE_FACILITATOR_URL` fails. Never put a secret in a `.env.*` file of `apps/app`: Git keeps them. The Cloudflare Vite plugin reads Worker secrets from `.env.development` too, and its message about a missing secret names that file. Put each secret in `.dev.vars`. The Relayer runs in the app's Worker ([ADR 0019](adr/0019-the-relayer-is-part-of-the-app.md)), and the Withdraw page calls it through the app's server functions.

## Deploy the testnet Environment

The `testnet` mode of each `cloudflare.config.ts` gives the Workers `ray-testnet-facilitator` and `ray-testnet-app`, the D1 database `ray-testnet` and the custom domains `testnet-facilitator.useray.xyz` and `testnet-app.useray.xyz` ([ADR 0020](adr/0020-each-environment-has-its-own-hosts-workers-and-database.md)). The `development` mode of `vp run dev` and the `test` mode of the tests give the local names `ray-local-facilitator`, `ray-local-app` and `ray-local`. Any other mode stops the build, so a `cf deploy` with no `--mode` (which builds in `production`) fails. Sign in with `cf auth login` first. No CI job deploys.

Deploy in this order, and stop at the first command that fails:

1. Apply the migrations to the remote database. Create the database once, then read its ID:

   ```sh
   cd apps/facilitator
   vp exec cf d1 create --name ray-testnet
   vp exec cf d1 list --name ray-testnet --fields uuid,name
   vp exec cf d1 migrations apply <DATABASE_ID> --dir ../../packages/db/migrations
   ```

2. Deploy the Facilitator, from `apps/facilitator`:

   ```sh
   vp exec cf deploy --mode testnet --secrets-file <FACILITATOR_SECRETS_FILE>
   ```

3. Deploy the app, from `apps/app`. `cf` refuses `--mode` for a TanStack Start project, so Vite builds the app in the testnet mode and `cf` deploys that build. The build records its mode, and `--prebuilt` deploys in it:

   ```sh
   vp build --mode testnet
   vp exec cf deploy --prebuilt --secrets-file <APP_SECRETS_FILE>
   ```

Each secret is set on its Worker. Put the values in a file outside the repo (`NAME=value` lines) and give it to `--secrets-file`, which uploads only the secrets that `cloudflare.config.ts` declares. To change one secret later, run `vp exec cf workers secrets update <NAME> --worker <WORKER>`, which asks for the value.

| Worker                    | Secret                       | What it is                                                              |
| ------------------------- | ---------------------------- | ----------------------------------------------------------------------- |
| `ray-testnet-facilitator` | `FACILITATOR_PRIVATE_KEY`    | Pays the gas of each payment on the EVM chains. Arc gas is paid in USDC |
| `ray-testnet-facilitator` | `FACILITATOR_STELLAR_SECRET` | Sends each Stellar settlement and pays its fee in XLM                   |
| `ray-testnet-app`         | `SEP10_SIGNING_KEY`          | Signs the SEP-10 challenges                                             |
| `ray-testnet-app`         | `SESSION_SECRET`             | Signs the Owners' sessions. Use 32 random bytes or more                 |
| `ray-testnet-app`         | `RELAYER_STELLAR_SECRET`     | The Relayer's fee account on Stellar                                    |
| `ray-testnet-app`         | `RELAYER_EVM_PRIVATE_KEY`    | Pays the gas of `receiveMessage` on each chain                          |

Use other keys than the ones in your `.dev.vars` files.
