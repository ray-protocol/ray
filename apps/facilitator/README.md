# @rayprotocol/facilitator

Ray's x402 Facilitator, a Cloudflare Worker. It is a stock `@x402/core` facilitator for the exact scheme, USDC only, on Base Sepolia, Arbitrum Sepolia and Arc testnet (`@x402/evm`) and on Stellar testnet (`@x402/stellar`). It pays the gas and the Stellar fees.

| Route                          | Auth    | What it does                                     |
| ------------------------------ | ------- | ------------------------------------------------ |
| `GET /health`                  | none    | `{ "status": "ok" }`                             |
| `GET /supported`               | API key | The four networks and the Facilitator's accounts |
| `POST /verify`, `POST /settle` | API key | Stock x402 bodies and answers                    |

The Worker is HTTP around core ([ADR 0012](../../docs/adr/0012-apps-compose-core-and-adapters.md)). [`src/ray.ts`](src/ray.ts) composes core's Owner and payment services over the `DB` binding with the settlement schemes of `@rayprotocol/evm` and `@rayprotocol/stellar`, and [`src/routes.ts`](src/routes.ts) maps them to the routes. The app issues and revokes the API keys in the same D1 database ([ADR 0014](../../docs/adr/0014-owners-live-in-one-d1-database.md)).

`/verify` and `/settle` give a stock x402 rejection, before any chain call, when `payTo` isn't a Receiving address (numbers 0 to 2) of the key's Owner on that chain (`invalid_exact_evm_payload_recipient_mismatch`, or `invalid_exact_stellar_payload_wrong_recipient` on Stellar), or when the network (`invalid_network`), the scheme (`unsupported_scheme`) or the asset (`invalid_payment_requirements`) isn't Ray's. Core's payment service makes these checks.

After a Stellar settlement, core writes the payment into `payments` (ADR 0018), with the ledger and its close time from Stellar RPC. The row's key is the chain and the transaction hash, so a repeat settle adds nothing. Core reads the ledger up to 3 times. If the read or the write still fails, `/settle` answers that the payment settled, and the Worker logs one `payment_not_recorded` JSON line with the chain, transaction hash, Receiving address, sender and amount to add by hand. EVM payments are read from Transfer logs instead (ADR 0015).

The Stellar scheme refuses a payment whose fee is above 100,000,000 stroops (10 XLM), in place of the upstream 50,000. The first payment to a Stellar Receiving address creates its USDC balance entry. On Dec 22, 2026 that fee was 41,785,625 stroops in simulation and 36,332,439 charged (transaction `c455e082…5ccd`), so the higher limit lets a Buyer pay a new address. The limit applies to every Stellar settle, so a hostile Owner can make the fee account pay up to 10 XLM per settle (ADR 0018). Alert on the fee account's balance.

```sh
vp run db:migrate:local   # at the root, once and after each new migration
vp run types              # generates .cloudflare/types from cloudflare.config.ts
vp run dev                # http://localhost:8787, with secrets from .dev.vars
vp test                   # runs in workerd, with the migrations applied to a test D1
```

| Secret                       | What it is                                                                                                        |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `FACILITATOR_PRIVATE_KEY`    | Pays the gas on all three EVM chains. Arc needs USDC for gas                                                      |
| `FACILITATOR_STELLAR_SECRET` | The secret key (S…) of a funded Stellar testnet account. It sends each Stellar settlement and pays its fee in XLM |

Without `FACILITATOR_STELLAR_SECRET`, the Worker settles only on the EVM chains and leaves Stellar testnet out of `/supported`. Set it before you deploy to settle Stellar payments. A secret that isn't a Stellar secret key stops every route.

`BASE_SEPOLIA_RPC_URL`, `ARBITRUM_SEPOLIA_RPC_URL`, `ARC_TESTNET_RPC_URL` and `STELLAR_TESTNET_RPC_URL` default to the public RPCs in `cloudflare.config.ts`.
