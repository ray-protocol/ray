# @rayprotocol/app

Ray's website, a TanStack Start app on a Cloudflare Worker. A Seller connects its Stellar wallet with Stellar Wallets Kit and signs a SEP-10 challenge, and that wallet becomes the Owner. Nothing goes on-chain. The Owner then creates up to 3 Unified Wallets, creates and revokes API keys, and copies the code for its x402 server. Each Unified Wallet shows its USDC balance on each chain and the payments into it, read from the chains ([ADR 0015](../../docs/adr/0015-payments-are-read-from-transfer-logs-into-d1.md)).

The app composes core in [`src/server/ray.ts`](src/server/ray.ts) and calls it from server functions in `src/server` ([ADR 0012](../../docs/adr/0012-apps-compose-core-and-adapters.md)). It doesn't call the Facilitator: both Workers bind the same D1 database ([ADR 0014](../../docs/adr/0014-owners-live-in-one-d1-database.md)). The session is a one-hour token in an `HttpOnly` cookie, so the dashboard renders on the server ([ADR 0013](../../docs/adr/0013-the-app-signs-owners-in-with-a-cookie-session.md)).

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

```sh
vp run db:migrate:local   # at the root, once and after each new migration
vp run dev                # http://localhost:5173, with secrets from .dev.vars
vp run build              # .cloudflare/output
vp run deploy
```

| Secret              | What it is                                              |
| ------------------- | ------------------------------------------------------- |
| `SEP10_SIGNING_KEY` | The Stellar secret key that signs SEP-10 challenges     |
| `SESSION_SECRET`    | Signs the Owner's sessions. Use 32 random bytes or more |

`HOME_DOMAIN` (the SEP-10 home domain, `localhost`) and `WEB_AUTH_DOMAIN` (the app's host, `localhost:5173`) are set in `cloudflare.config.ts`. Set both to the real domains before you deploy.

`BASE_SEPOLIA_RPC_URL`, `ARBITRUM_SEPOLIA_RPC_URL` and `ARC_TESTNET_RPC_URL` in `cloudflare.config.ts` are the RPCs that the app reads balances and `Transfer` logs from. Each must serve `eth_getLogs` over the block range set for its chain in `src/server/ray.ts`: 50,000 blocks on Base Sepolia, 2,000,000 on Arbitrum Sepolia and 10,000 on Arc testnet. `sepolia.base.org` allows only 200, so Base Sepolia uses publicnode. `STELLAR_TESTNET_RPC_URL` is the Stellar RPC that the app reads the Stellar USDC balance from. Stellar payments are not read from the chain: they are the rows that Ray's Facilitator writes when it settles ([ADR 0018](../../docs/adr/0018-stellar-payments-are-written-by-rays-facilitator.md)).

| Build variable         | What it is                                                                                                          |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `VITE_FACILITATOR_URL` | The Facilitator's URL that the code for an x402 server shows. Defaults to `http://localhost:8787`                   |
| `VITE_RELAYER_URL`     | The Relayer's URL. The browser calls it to quote, send and follow a Withdrawal. Defaults to `http://localhost:8788` |

The Withdraw page picks a Unified Wallet, then lets the Owner choose an amount per chain and a recipient. It shows the recipient, amounts and Circle fees before the wallet asks for one signature. Before the wallet is asked, the page checks that the Relayer's transaction pays the recipient, amounts and fees it shows (`checkQuote`). The Owner's browser calls the Relayer directly ([ADR 0016](../../docs/adr/0016-the-relayer-is-a-worker-that-the-owners-browser-calls.md)), and the page follows each Withdrawal until it is Done, Partly done or Failed. The Payments page merges every wallet's payments (`combinePayments` in core), newest first.

Chain and USDC logos are the issuers' own artwork in `src/assets/logos` (see `SOURCES.md` there).

Components in `src/components/ui` come from the shadcn CLI (`components.json`, Base UI, the Lyra style), and the lint skips them. The app has no automated tests of its own. Core's tests cover sign-in, Unified Wallets, API keys, balances and payments.
