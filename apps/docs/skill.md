---
name: ray
description: Add Ray to a TypeScript x402 server so it takes agentic payments in USDC on Base Sepolia, Arbitrum Sepolia, Arc testnet and Stellar testnet into one Unified Wallet, or pay a Ray provider from a Buyer. Use when code imports @rayprotocol/x402, when a user mentions Ray, a Unified Wallet, a Wallet ID (ray_…) or testnet-facilitator.useray.xyz, or wants x402 payments that end up on Stellar.
---

# Ray

Ray lets merchants and API providers accept agentic payments natively on any chain and settle them to one Stellar wallet. No extra wallets, no gas, no manual bridging. Today Ray settles x402 payments in USDC, and MPP is next. Buyers pay with stock x402 clients, with no plugin or extension. The Owner withdraws to Stellar with one signature in the app. Ray runs on testnet only.

Docs: https://docs.useray.xyz/llms.txt

## What the user must do in a browser

An agent cannot do these steps. Ask the user to do them at https://testnet-app.useray.xyz:

1. Sign in with a Stellar wallet set to Testnet. That account is the Owner.
2. Create a Unified Wallet and copy its Wallet ID (`ray_…`, public).
3. Create an API key and copy it (`ray_sk_…`, secret, shown once).

Put both in the server's environment as `WALLET_ID` and `RAY_API_KEY`. Never write the API key into code.

## Add Ray to an x402 server

Install:

```sh
npm i @rayprotocol/x402 @x402/core @x402/evm @x402/stellar @x402/hono hono@4 @hono/node-server
```

Use `hono@4`: `@x402/hono` 2.35 refuses Hono 5. For Express, use `@x402/express express` instead of the Hono packages. Set `"type": "module"` in `package.json`.

```ts
import { serve } from "@hono/node-server";
import { accepts } from "@rayprotocol/x402";
import { HTTPFacilitatorClient, x402ResourceServer } from "@x402/core/server";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { paymentMiddleware } from "@x402/hono";
import { ExactStellarScheme } from "@x402/stellar/exact/server";
import { Hono } from "hono";

const headers = { Authorization: `Bearer ${process.env.RAY_API_KEY}` };
const facilitator = new HTTPFacilitatorClient({
  url: "https://testnet-facilitator.useray.xyz",
  createAuthHeaders: async () => ({ verify: headers, settle: headers, supported: headers }),
});

const routes = {
  "GET /weather": {
    accepts: await accepts({
      walletId: process.env.WALLET_ID!,
      price: "$0.01",
      env: "testnet",
      facilitator,
    }),
  },
};

const server = new x402ResourceServer(facilitator)
  .register("eip155:*", new ExactEvmScheme())
  .register("stellar:*", new ExactStellarScheme());

const app = new Hono()
  .use(paymentMiddleware(routes, server))
  .get("/weather", (c) => c.json({ forecast: "sunny" }));

serve({ fetch: app.fetch, port: 4021 });
```

## Rules

- Always set `url` on `HTTPFacilitatorClient`. Without it, the API key goes to https://x402.org/facilitator.
- `env` is `"testnet"`. No other value works yet.
- Register both `eip155:*` and `stellar:*`. Without the Stellar scheme, the middleware throws `RouteConfigurationError`.
- Call `accepts()` once at startup, not per request. It throws at startup when the setup is wrong.
- Do not hand-write `payTo`. Ray's Facilitator refuses a `payTo` that is not a Receiving address of the API key's Owner.
- Ray settles USDC only, with the `exact` scheme, x402 version 2.

## Errors from accepts()

| Error                                  | Fix                                                   |
| -------------------------------------- | ----------------------------------------------------- |
| `FacilitatorSupportedError` with `401` | `RAY_API_KEY` is missing, wrong or revoked            |
| `NoRayChainError`                      | `url` is not `https://testnet-facilitator.useray.xyz` |
| `UnknownEnvError`                      | Set `env: "testnet"`                                  |
| `WalletIdError`                        | `WALLET_ID` is empty or has a typo                    |

## Check the integration

`curl -i http://localhost:4021/weather` must answer `402` with a `PAYMENT-REQUIRED` header. It lists 4 options: 3 EVM chains with the same `0x…` `payTo`, and Stellar with a `C…` `payTo`. `receivingAddress(walletId, "evm")` and `receivingAddress(walletId, "stellar")` from `@rayprotocol/x402` give the expected values.

## Pay a provider

A Buyer needs nothing from Ray. Use `@x402/fetch`:

```ts
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { wrapFetchWithPayment, x402Client } from "@x402/fetch";
import { privateKeyToAccount } from "viem/accounts";

const account = privateKeyToAccount(process.env.BUYER_PRIVATE_KEY as `0x${string}`);
const client = new x402Client().register("eip155:84532", new ExactEvmScheme(account));
const response = await wrapFetchWithPayment(fetch, client)("http://localhost:4021/weather");
```

The Buyer needs testnet USDC (https://faucet.circle.com) and no gas. On Stellar, use `ExactStellarScheme` and `createEd25519Signer` from `@x402/stellar`. The Stellar Buyer needs a USDC trustline.

## Withdrawals

Withdrawals happen in the app, signed by the Owner's wallet. There is no public API for them. Each Leg moves at least 1 USDC. A `G…` recipient needs a trustline to `USDC:GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`.
