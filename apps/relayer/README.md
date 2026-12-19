# @rayprotocol/relayer

Carries one Withdrawal from Base Sepolia, Arbitrum Sepolia and Arc testnet to Stellar testnet from the command line ([issue #8](https://github.com/ray-protocol/ray/issues/8), [issue #9](https://github.com/ray-protocol/ray/issues/9)). The Owner signs one Stellar transaction, and Ray's fee account pays every fee.

The steps of a Withdrawal are core's withdrawal service (`@rayprotocol/core/withdrawals`). [`bin/withdraw.ts`](bin/withdraw.ts) composes it with the adapters for EVM chains (`@rayprotocol/evm`), Stellar RPC (`@rayprotocol/stellar`) and Circle's Iris (`@rayprotocol/circle`), reads the command line and saves the progress file ([ADR 0012](../../docs/adr/0012-apps-compose-core-and-adapters.md)).

```sh
cd apps/relayer
cp .env.example .env   # then fill it in, see below
bin/fund.sh            # walks you through the faucets for the relayer's gas and Unified Wallet 0
vp run withdraw        # withdraws Unified Wallet 0's whole balance on every chain to the Owner
```

| Variable                   | What it is                                                                  |
| -------------------------- | --------------------------------------------------------------------------- |
| `OWNER_SECRET`             | The Owner's Stellar secret key. It only signs the `RayRouter.withdraw` call |
| `RELAYER_STELLAR_SECRET`   | Ray's fee account on Stellar testnet, funded by friendbot                   |
| `RELAYER_EVM_PRIVATE_KEY`  | Pays the gas for `receiveMessage` on each chain (ETH, and USDC on Arc)      |
| `BASE_SEPOLIA_RPC_URL`     | Optional. Defaults to `https://sepolia.base.org`                            |
| `ARBITRUM_SEPOLIA_RPC_URL` | Optional. Defaults to `https://sepolia-rollup.arbitrum.io/rpc`              |
| `ARC_TESTNET_RPC_URL`      | Optional. Defaults to `https://rpc.testnet.arc.io`                          |

`bin/fund.sh [index]` is a wizard. It shows the Receiving address of Unified Wallet `index` (0 by default) and the relayer's EVM address. Then it opens each faucet that's still needed and waits until the funds arrive. It skips any chain that already holds enough.

The withdrawal service:

1. reads the Receiving address's USDC balance on each chain and plans one Leg per chain holding at least 1 USDC. It checks that `RayFactory` has code on each chain, and that a G… or M… recipient has a USDC trustline;
2. reads each chain's Fast Transfer fee from Iris and builds the unsigned `RayRouter.withdraw` transaction, with a 5-minute limit;
3. has the Owner sign it, then fee-bumps and submits it from Ray's fee account;
4. polls Iris until it has attested one message per Leg;
5. carries each Leg on its own, all at the same time: `receiveMessage` on the Leg's chain, then Iris for the burn, then `mint_and_forward` on Stellar.

A Leg ends Arrived or Failed. It fails when the Receiving address (`RayAccount`) logs `LegFailed`, for example because the Leg asks for more than the balance. A failed Leg moves nothing, and its money stays in the Unified Wallet. The script then checks that `MessageTransmitterV2` has marked the message's nonce as used and refuses the message a second time, so that approval can never move money later. The Withdrawal ends Done, Partly done or Failed, and the saved file records it as `status`, with each Leg's own `status`. The script exits with an error unless it is Done, or if the Owner's XLM balance changed.

`--leg chain` or `--leg chain=amount` picks the Legs instead, one per chain: `base-sepolia`, `arbitrum-sepolia` or `arc-testnet`, with an amount in USDC subunits (6 decimals). With no amount, the Leg takes the chain's whole balance. An amount above the balance is allowed, and that Leg fails. `--index` and `--recipient` (G…, C… or M…) change the other defaults.

The script saves after every step to `results/withdrawal.json`, or the file named by `--out` (relative to this folder), and resumes from there when run again. It saves the fee-bumped transaction before sending it, so a rerun looks that transaction up instead of sending a second Withdrawal. If one Leg stops, for example on a gas or RPC error, the other Legs carry on, and a rerun picks up the stopped one. The files of live runs are committed as evidence: `results/base-sepolia.json` (#8), `results/three-chains.json` and `results/partly-done.json` (#9).
