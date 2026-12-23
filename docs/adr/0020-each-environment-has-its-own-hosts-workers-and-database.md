# Each environment has its own hosts, Workers, database and keys

Ray runs on testnet until the audit. Its hosts are `testnet-app.useray.xyz` and `testnet-facilitator.useray.xyz`. Mainnet will use `app.useray.xyz` and `facilitator.useray.xyz`. Each environment has its own Workers (`ray-testnet-app`, `ray-testnet-facilitator`), its own D1 database (`ray-testnet`), its own secrets, its own API keys and its own SEP-10 home domain, which is the app's host. A name has one level below `useray.xyz`, so Universal SSL covers it. `cf deploy --mode testnet` deploys an environment from a command, and no CI job deploys.

The SDK has no Facilitator URL in it. A Seller writes the URL from the docs into the stock `HTTPFacilitatorClient`, with its API key as a Bearer header. `accepts({ env })` throws `NoRayChainError` when the Facilitator does not support the chains of `env`, so a testnet URL with `env: "mainnet"` stops the server at startup.

## Considered Options

- **One host per service for both environments, with the environment chosen inside:** rejected. Testnet and mainnet would share a database and a key table, and one bug could pay out real money against test data.
- **A default URL in `createFacilitator`:** rejected, and `createFacilitator` is removed. It hid the URL that a Seller must know and put an environment into the package. A stock client with `url` set is the same size.

## Consequences

- The Facilitator's URL appears in the docs, the app, the examples and the README. A test checks that the app's env files and `cloudflare.config.ts` agree. The app's build fails when a URL is missing, with no fallback to localhost.
- An API key from one environment does not work in the other.
- Without `url`, the stock `HTTPFacilitatorClient` sends the key to `https://x402.org/facilitator`. Every snippet in the docs and in the app sets `url`.
