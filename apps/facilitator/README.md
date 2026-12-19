# @rayprotocol/facilitator

Ray's x402 Facilitator, a Cloudflare Worker. It is a stock `@x402/core` facilitator for the exact EVM scheme, USDC only, on Base Sepolia, Arbitrum Sepolia and Arc testnet, and it pays the gas.

| Route                          | Auth    | What it does                                     |
| ------------------------------ | ------- | ------------------------------------------------ |
| `GET /health`                  | none    | `{ "status": "ok" }`                             |
| `GET /supported`               | API key | The three networks and the Facilitator's address |
| `POST /verify`, `POST /settle` | API key | Stock x402 bodies and answers                    |

The website signs the Owner in and manages its API keys and Unified Wallets through these routes ([ADR 0011](../../docs/adr/0011-the-facilitator-worker-signs-owners-in-for-the-website.md)). Only `WEBSITE_ORIGIN` gets CORS headers.

| Route                        | Auth    | What it does                                                                                             |
| ---------------------------- | ------- | -------------------------------------------------------------------------------------------------------- |
| `GET /auth?account=G…`       | none    | A SEP-10 challenge on testnet: `{ transaction, network_passphrase }`                                     |
| `POST /auth`                 | none    | Takes `{ transaction }`, the challenge signed by the Owner. Gives `{ token }`, a session for one hour    |
| `GET /owner`                 | session | `{ owner }`, the G… address of the session                                                               |
| `GET /owner/wallets`         | session | The Owner's Unified Wallets, each with its Wallet ID and Receiving address, and the `limit` of 3         |
| `POST /owner/wallets`        | session | Creates the next Unified Wallet (0, 1 or 2). A fourth gets 409                                           |
| `GET /owner/api-keys`        | session | The Owner's API keys, each with an ID, its last 4 characters and when it was made, and the `limit` of 10 |
| `POST /owner/api-keys`       | session | Issues an API key. This is the only time the full key is given. An eleventh gets 409                     |
| `DELETE /owner/api-keys/:id` | session | Revokes the key. The Facilitator then answers 401 to it                                                  |

`/verify` and `/settle` give a stock x402 rejection, before any chain call, when `payTo` isn't a Receiving address (numbers 0 to 2) of the key's Owner (`invalid_exact_evm_payload_recipient_mismatch`), or when the network (`invalid_network`), the scheme (`unsupported_scheme`) or the asset (`invalid_payment_requirements`) isn't Ray's.

An API key is `ray_sk_<Owner>_<secret>`. Each Owner is a SQLite Durable Object that stores only the SHA-256 of its keys, and the numbers of its Unified Wallets ([ADR 0009](../../docs/adr/0009-facilitator-is-a-worker-with-a-durable-object-per-owner.md)).

```sh
vp run types   # generates .cloudflare/types from cloudflare.config.ts
vp run dev     # http://localhost:8787, with secrets from .dev.vars
vp test        # runs in workerd
```

| Secret                    | What it is                                                |
| ------------------------- | --------------------------------------------------------- |
| `FACILITATOR_PRIVATE_KEY` | Pays the gas on all three chains. Arc needs USDC for gas  |
| `SEP10_SIGNING_KEY`       | The Stellar secret key that signs SEP-10 challenges       |
| `SESSION_SECRET`          | Signs the website's sessions. Use 32 random bytes or more |

`BASE_SEPOLIA_RPC_URL`, `ARBITRUM_SEPOLIA_RPC_URL` and `ARC_TESTNET_RPC_URL` default to the public RPCs in `cloudflare.config.ts`. `HOME_DOMAIN` (the SEP-10 home domain, `localhost`), `WEB_AUTH_DOMAIN` (the host that serves `/auth`, `localhost:8787`) and `WEBSITE_ORIGIN` (`http://localhost:5173`) are set there too. Set all three to the real domains before you deploy.

The `Owner` Durable Object takes its tables and migrations from `@rayprotocol/db` and migrates before its first write ([ADR 0014](../../docs/adr/0014-the-owner-durable-object-migrates-before-its-first-write.md)). If your local state is from before that change, delete `.cloudflare/state` once.
