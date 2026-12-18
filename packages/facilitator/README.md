# @rayprotocol/facilitator

Ray's x402 Facilitator, a Cloudflare Worker. It is a stock `@x402/core` facilitator for the exact EVM scheme, USDC only, on Base Sepolia, Arbitrum Sepolia and Arc testnet, and it pays the gas.

| Route                          | Auth         | What it does                                                      |
| ------------------------------ | ------------ | ----------------------------------------------------------------- |
| `GET /health`                  | none         | `{ "status": "ok" }`                                              |
| `GET /supported`               | API key      | The three networks and the Facilitator's address                  |
| `POST /verify`, `POST /settle` | API key      | Stock x402 bodies and answers                                     |
| `POST /owners/:owner/api-keys` | `SEED_TOKEN` | Issues an API key for an Owner. The website takes this over later |

`/verify` and `/settle` give a stock x402 rejection, before any chain call, when `payTo` isn't a Receiving address (numbers 0 to 2) of the key's Owner (`invalid_exact_evm_payload_recipient_mismatch`), or when the network (`invalid_network`), the scheme (`unsupported_scheme`) or the asset (`invalid_payment_requirements`) isn't Ray's.

An API key is `ray_sk_<Owner>_<secret>`. Each Owner is a SQLite Durable Object that stores only the SHA-256 of its keys ([ADR 0009](../../docs/adr/0009-facilitator-is-a-worker-with-a-durable-object-per-owner.md)).

```sh
vp run types   # generates .cloudflare/types from cloudflare.config.ts
vp run dev     # http://localhost:8787, with secrets from .dev.vars
vp run seed --owner G…
vp test        # runs in workerd
```

| Secret                    | What it is                                               |
| ------------------------- | -------------------------------------------------------- |
| `FACILITATOR_PRIVATE_KEY` | Pays the gas on all three chains. Arc needs USDC for gas |
| `SEED_TOKEN`              | Lets the seed command issue API keys                     |

`BASE_SEPOLIA_RPC_URL`, `ARBITRUM_SEPOLIA_RPC_URL` and `ARC_TESTNET_RPC_URL` default to the public RPCs in `cloudflare.config.ts`.
