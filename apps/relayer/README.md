# @rayprotocol/relayer

Ray's Relayer, a Cloudflare Worker. It quotes a Withdrawal, sponsors the Owner's signed Stellar transaction, and carries each Leg from `RayRouter` through Circle to USDC on Stellar. The Owner signs once, and Ray pays the Stellar fee and the gas on each chain ([ADR 0016](../../docs/adr/0016-the-relayer-is-a-worker-that-the-owners-browser-calls.md)).

| Route                                           | What it does                                                                                                                                         |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`                                   | `{ "status": "ok" }`                                                                                                                                 |
| `POST /quotes`                                  | `{ owner, index, recipient?, legs? }` gives the unsigned `RayController.withdraw` transaction with a 5-minute limit, each Leg's max fee and warnings |
| `POST /withdrawals`                             | `{ transaction }` takes the Owner's signed transaction, fee-bumps and sends it, and answers 202 with the Withdrawal                                  |
| `GET /withdrawals/:id`                          | The Withdrawal: In progress, Done, Partly done or Failed, each Leg Sending, Arrived or Failed, and the transaction hashes with explorer links        |
| `GET /owners/:owner/wallets/:index/withdrawals` | The 20 newest Withdrawals of a Unified Wallet                                                                                                        |

The routes need no login. A quote reads public data, and a submit carries the Owner's signature. Errors answer `{ "error": { "code", "message" } }`: 400 for a refused request, 410 for a lapsed quote, 429 for the 11th Withdrawal of a Unified Wallet in 24 hours, and 502 when Stellar, Circle or a chain didn't answer.

The logic is core's relayer service (`@rayprotocol/core/relayer`). [`src/ray.ts`](src/ray.ts) composes it with the adapters, [`src/routes.ts`](src/routes.ts) maps it to HTTP, and [`src/relay.ts`](src/relay.ts) is the Durable Object that runs a Withdrawal's alarms.

```sh
vp run db:migrate:local   # at the root, once and after each new migration
vp run types              # generates .cloudflare/types from cloudflare.config.ts
vp run dev                # http://localhost:8788, with secrets from .dev.vars
vp test                   # runs in workerd, with the migrations applied to a test D1
```

| Secret                    | What it is                                                                 |
| ------------------------- | -------------------------------------------------------------------------- |
| `RELAYER_STELLAR_SECRET`  | Ray's fee account on Stellar testnet. It pays for each Withdrawal and mint |
| `RELAYER_EVM_PRIVATE_KEY` | Pays the gas for `receiveMessage` on each chain (ETH, and USDC on Arc)     |

`STELLAR_RPC_URL`, `BASE_SEPOLIA_RPC_URL`, `ARBITRUM_SEPOLIA_RPC_URL` and `ARC_TESTNET_RPC_URL` default to the public RPCs in `cloudflare.config.ts`. A run of a Durable Object makes many RPC calls, so the Worker needs a Workers Paid plan.

A Withdrawal runs like this:

1. `submit` checks that the transaction is one `RayController.withdraw` call, with a Stellar Leg, EVM Legs or both, signed by its Owner with a time limit of at most 5 minutes. It simulates it, fee-bumps it, and saves it. It refuses a lapsed quote and the 11th Withdrawal of a Unified Wallet in 24 hours.
2. The Withdrawal's Durable Object sends the transaction, then polls Iris for one message per Leg.
3. Each Leg runs on its own: `receiveMessage` on its chain, Iris for the burn, then `mint_and_forward` on Stellar.
4. A Leg that stops on a gas, RPC or network error is tried again with a growing wait (2 seconds up to 60 seconds). After 20 runs with no progress Ray stops and writes why in the Withdrawal's note. A failure that would repeat is not tried again.

A Leg ends Arrived or Failed. It fails when the Receiving address logs `LegFailed`, for example because the Leg asks for more than the balance. A failed Leg moves nothing, and its money stays in the Unified Wallet. The Relayer then checks that `MessageTransmitterV2` has marked the message's nonce as used, so that approval can never move money later.

A Stellar Leg (`legs: [{ "chain": "stellar-testnet", "amount": "25000000" }]`, 7 decimals) moves the Unified Wallet's Stellar USDC with `RayController.withdraw` ([ADR 0017](../../docs/adr/0017-stellar-receiving-address-is-a-rayaccount-from-raycontroller.md)). It has an exact amount and no max fee, and the first one deploys the Unified Wallet's `RayAccount` in the same transaction. It needs no Circle step: it ends in that one transaction, Arrived on `stellar_leg_sent` or Failed on `stellar_leg_failed`. A Withdrawal can have a Stellar Leg and EVM Legs together. The same `RayController.withdraw` then calls `RayRouter.withdraw` for the EVM Legs under the Owner's one approval, and a failed Stellar Leg doesn't stop them. A Withdrawal with only a Stellar Leg ends after its one transaction.

## Command line

Carries one Withdrawal from Base Sepolia, Arbitrum Sepolia and Arc testnet to Stellar testnet from the command line ([issue #8](https://github.com/ray-protocol/ray/issues/8), [issue #9](https://github.com/ray-protocol/ray/issues/9)). The Owner signs one Stellar transaction, and Ray's fee account pays every fee.

The steps of a Withdrawal are core's withdrawal service (`@rayprotocol/core/withdrawals`). [`bin/withdraw.ts`](bin/withdraw.ts) composes it with the adapters for EVM chains (`@rayprotocol/evm`), Stellar RPC (`@rayprotocol/stellar`) and Circle's Iris (`@rayprotocol/circle`), reads the command line and saves the progress file ([ADR 0012](../../docs/adr/0012-apps-compose-core-and-adapters.md)).

```sh
cd apps/relayer
cp .env.example .env   # then fill it in, see below
bin/fund.sh            # walks you through the faucets for the relayer's gas and Unified Wallet 0
vp run withdraw        # withdraws Unified Wallet 0's whole balance on every chain to the Owner
```

| Variable                   | What it is                                                                      |
| -------------------------- | ------------------------------------------------------------------------------- |
| `OWNER_SECRET`             | The Owner's Stellar secret key. It only signs the `RayController.withdraw` call |
| `RELAYER_STELLAR_SECRET`   | Ray's fee account on Stellar testnet, funded by friendbot                       |
| `RELAYER_EVM_PRIVATE_KEY`  | Pays the gas for `receiveMessage` on each chain (ETH, and USDC on Arc)          |
| `BASE_SEPOLIA_RPC_URL`     | Optional. Defaults to `https://sepolia.base.org`                                |
| `ARBITRUM_SEPOLIA_RPC_URL` | Optional. Defaults to `https://sepolia-rollup.arbitrum.io/rpc`                  |
| `ARC_TESTNET_RPC_URL`      | Optional. Defaults to `https://rpc.testnet.arc.io`                              |

`bin/fund.sh [index]` is a wizard. It shows the Receiving address of Unified Wallet `index` (0 by default) and the relayer's EVM address. Then it opens each faucet that's still needed and waits until the funds arrive. It skips any chain that already holds enough.

The withdrawal service:

1. reads the Receiving address's USDC balance on each chain and plans one Leg per chain holding at least 1 USDC. It checks that `RayFactory` has code on each chain, and that a G… or M… recipient has a USDC trustline;
2. reads each chain's Fast Transfer fee from Iris and builds the unsigned `RayController.withdraw` transaction, with a 5-minute limit;
3. has the Owner sign it, then fee-bumps and submits it from Ray's fee account;
4. polls Iris until it has attested one message per Leg;
5. carries each Leg on its own, all at the same time: `receiveMessage` on the Leg's chain, then Iris for the burn, then `mint_and_forward` on Stellar.

A Leg ends Arrived or Failed. It fails when the Receiving address (`RayAccount`) logs `LegFailed`, for example because the Leg asks for more than the balance. A failed Leg moves nothing, and its money stays in the Unified Wallet. The script then checks that `MessageTransmitterV2` has marked the message's nonce as used and refuses the message a second time, so that approval can never move money later. The Withdrawal ends Done, Partly done or Failed, and the saved file records it as `status`, with each Leg's own `status`. The script exits with an error unless it is Done, or if the Owner's XLM balance changed.

`--leg chain` or `--leg chain=amount` picks the Legs instead, one per chain: `base-sepolia`, `arbitrum-sepolia` or `arc-testnet`, with an amount in USDC subunits (6 decimals), or `stellar-testnet` (7 decimals). With no amount, the Leg takes the chain's whole balance. An amount above the balance is allowed, and that Leg fails. `--index` and `--recipient` (G…, C… or M…) change the other defaults.

The script saves after every step to `results/withdrawal.json`, or the file named by `--out` (relative to this folder), and resumes from there when run again. It saves the fee-bumped transaction before sending it, so a rerun looks that transaction up instead of sending a second Withdrawal. If one Leg stops, for example on a gas or RPC error, the other Legs carry on, and a rerun picks up the stopped one. The files of live runs are committed as evidence: `results/base-sepolia.json` (#8), `results/three-chains.json` and `results/partly-done.json` (#9).
