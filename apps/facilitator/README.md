# @rayprotocol/facilitator

Ray's x402 Facilitator, a Cloudflare Worker. It is a stock `@x402/core` facilitator for the exact EVM scheme, USDC only, on Base Sepolia, Arbitrum Sepolia and Arc testnet, and it pays the gas.

| Route                          | Auth    | What it does                                     |
| ------------------------------ | ------- | ------------------------------------------------ |
| `GET /health`                  | none    | `{ "status": "ok" }`                             |
| `GET /supported`               | API key | The three networks and the Facilitator's address |
| `POST /verify`, `POST /settle` | API key | Stock x402 bodies and answers                    |

The Worker is HTTP around core ([ADR 0012](../../docs/adr/0012-apps-compose-core-and-adapters.md)). [`src/ray.ts`](src/ray.ts) composes core's Owner and payment services over the `DB` binding and `@rayprotocol/evm`'s settlement, and [`src/routes.ts`](src/routes.ts) maps them to the routes. The app issues and revokes the API keys in the same D1 database ([ADR 0014](../../docs/adr/0014-owners-live-in-one-d1-database.md)).

`/verify` and `/settle` give a stock x402 rejection, before any chain call, when `payTo` isn't a Receiving address (numbers 0 to 2) of the key's Owner (`invalid_exact_evm_payload_recipient_mismatch`), or when the network (`invalid_network`), the scheme (`unsupported_scheme`) or the asset (`invalid_payment_requirements`) isn't Ray's. Core's payment service makes these checks.

```sh
vp run db:migrate:local   # at the root, once and after each new migration
vp run types              # generates .cloudflare/types from cloudflare.config.ts
vp run dev                # http://localhost:8787, with secrets from .dev.vars
vp test                   # runs in workerd, with the migrations applied to a test D1
```

| Secret                    | What it is                                               |
| ------------------------- | -------------------------------------------------------- |
| `FACILITATOR_PRIVATE_KEY` | Pays the gas on all three chains. Arc needs USDC for gas |

`BASE_SEPOLIA_RPC_URL`, `ARBITRUM_SEPOLIA_RPC_URL` and `ARC_TESTNET_RPC_URL` default to the public RPCs in `cloudflare.config.ts`.
