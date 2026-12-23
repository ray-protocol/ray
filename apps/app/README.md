# @rayprotocol/app

Ray's website, a TanStack Start app on a Cloudflare Worker. A Seller connects its Stellar wallet with Stellar Wallets Kit and signs a SEP-10 challenge, and that wallet becomes the Owner. Nothing goes on-chain. The Owner then creates up to 3 Unified Wallets, creates and revokes API keys, and copies the code for its x402 server. Each Unified Wallet shows its USDC balance on each chain and the payments into it, read from the chains ([ADR 0015](../../docs/adr/0015-payments-are-read-from-transfer-logs-into-d1.md)).

The app composes core in [`src/server/ray.ts`](src/server/ray.ts) and calls it from server functions in `src/server` ([ADR 0012](../../docs/adr/0012-apps-compose-core-and-adapters.md)). The Relayer runs in the same Worker ([ADR 0019](../../docs/adr/0019-the-relayer-is-part-of-the-app.md)): [`src/server.ts`](src/server.ts) is the Worker's entry, and it exports the `WithdrawalRelay` Durable Object next to TanStack Start's handler. It doesn't call the Facilitator: both Workers bind the same D1 database ([ADR 0014](../../docs/adr/0014-owners-live-in-one-d1-database.md)). The session is a one-hour token in an `HttpOnly` cookie, so the dashboard renders on the server ([ADR 0013](../../docs/adr/0013-the-app-signs-owners-in-with-a-cookie-session.md)).

| Route                   | Page                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------ |
| `/sign-in`              | Connect a wallet and sign the challenge                                                                |
| `/`                     | Overview                                                                                               |
| `/wallets`              | The Owner's Unified Wallets and their balances                                                         |
| `/wallets/$walletIndex` | One Unified Wallet: its Wallet ID, balance, payments and the code for it                               |
| `/payments`             | Payments of every Unified Wallet, filtered by wallet and chain (`?wallet=1&chain=arc-testnet`)         |
| `/withdraw`             | Withdraw from one Unified Wallet (`?wallet=1`): the form, its balances and its withdrawals on one page |
| `/api-keys`             | The Owner's API keys                                                                                   |

The routes are files in `src/routes`. The build writes `src/routeTree.gen.ts` from them; commit it after you add or move a route. A visit to a dashboard page without a session goes to `/sign-in?redirect=…`.

Two more routes are for wallets, not for people ([ADR 0022](../../docs/adr/0022-the-app-serves-sep-10-over-http-beside-its-cookie-session.md)): `/.well-known/stellar.toml` holds the SEP-10 endpoint and the public signing key, and `/auth` is the SEP-10 endpoint. `GET /auth?account=G…` gives a challenge, and `POST /auth` gives a token for a signed one. The token is the session's token. `/auth` sets no cookie.

```sh
vp run db:migrate:local   # at the root, once and after each new migration
vp run dev                # http://localhost:5173, with secrets from .dev.vars
vp run build              # the testnet build, in .cloudflare/output
```

[`docs/development.md`](../../docs/development.md#deploy-the-testnet-environment) gives the deploy order and the commands.

| Secret                    | What it is                                                                          |
| ------------------------- | ----------------------------------------------------------------------------------- |
| `SEP10_SIGNING_KEY`       | The Stellar secret key that signs SEP-10 challenges                                 |
| `SESSION_SECRET`          | Signs the Owner's sessions. Use 32 random bytes or more                             |
| `RELAYER_STELLAR_SECRET`  | The Relayer's fee account on Stellar. It pays for `withdraw` and `mint_and_forward` |
| `RELAYER_EVM_PRIVATE_KEY` | The Relayer's EVM key. It pays the gas of `receiveMessage` on each chain            |

Put each secret in `.dev.vars`, never in `.env.development` or `.env.testnet`: Git keeps those files.

`HOME_DOMAIN` (the SEP-10 home domain) and `WEB_AUTH_DOMAIN` (the app's host) are set in `cloudflare.config.ts`. In the `testnet` mode both are `testnet-app.useray.xyz`, and in `vp run dev` they are `localhost` and `localhost:5173`.

`BASE_SEPOLIA_RPC_URL`, `ARBITRUM_SEPOLIA_RPC_URL` and `ARC_TESTNET_RPC_URL` in `cloudflare.config.ts` are the RPCs that the app reads balances and `Transfer` logs from. Each must serve `eth_getLogs` over the block range set for its chain in `src/server/ray.ts`: 50,000 blocks on Base Sepolia, 2,000,000 on Arbitrum Sepolia and 10,000 on Arc testnet. `sepolia.base.org` allows only 200, so Base Sepolia uses publicnode. `STELLAR_TESTNET_RPC_URL` is the Stellar RPC that the app reads the Stellar USDC balance from, and that the Relayer sends each Withdrawal to. The Relayer uses the same EVM RPCs. Stellar payments are not read from the chain: they are the rows that Ray's Facilitator writes when it settles ([ADR 0018](../../docs/adr/0018-stellar-payments-are-written-by-rays-facilitator.md)).

| Build variable         | What it is                                                                                                                                |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_FACILITATOR_URL` | The Facilitator's URL that the code for an x402 server shows. `.env.development` and `.env.testnet` hold it, and a build without it fails |

The Withdraw page picks a Unified Wallet, then lets the Owner choose an amount per chain and a recipient. It shows the recipient, amounts and Circle fees before the wallet asks for one signature. Before the wallet is asked, the page checks that the Relayer's transaction pays the recipient, amounts and fees it shows (`checkQuote`). The page quotes, sends and follows a Withdrawal through the server functions in [`src/server/withdrawals.ts`](src/server/withdrawals.ts). Each one needs the session: a transaction must be the session Owner's, and the status and the list show only that Owner's Withdrawals. They call the plain functions in [`src/server/withdrawing.ts`](src/server/withdrawing.ts), which take the session's Owner. The `WithdrawalRelay` Durable Object carries each Withdrawal with its alarm, so it keeps running after the session ends, and the page follows it until it is Done, Partly done or Failed. The Payments page merges every wallet's payments (`combinePayments` in core), newest first.

Chain and USDC logos are the issuers' own artwork in `src/assets/logos` (see `SOURCES.md` there).

Components in `src/components/ui` come from the shadcn CLI (`components.json`, Base UI, the Lyra style), and the lint skips them. `vp -C apps/app test` runs the Withdrawal tests in workerd with a D1 database (`test/`). They call the plain functions and the Durable Object with the fake chain and Circle ports of `test/world.ts`, and render a Done, a Partly done and a Failed Withdrawal as the Withdraw page shows them. Each other page has one test (`test/*-page.test.tsx`) that renders its view to HTML. These pages are sign-in, the dashboard home, Payments, API keys, Unified Wallets and a Unified Wallet. Apart from sign-in, the tests take their data from the real Owner and activity services, over the same fake ports. The same tests run a SEP-10 client against `/auth` and the TOML (`test/web-auth.test.ts`). Core's tests cover the logic of sign-in, Unified Wallets, API keys, balances and payments.
