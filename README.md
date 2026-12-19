<div align="center">
  <img height="160x" width="192x" src="assets/logomark.svg" />

  <h1 style="margin-top:20px;">Ray Protocol</h1>
</div>

Ray lets a Seller with only a Stellar wallet take [x402](https://x402.org) payments in USDC on EVM chains, and withdraw the money to Stellar with one signature.

Ray is for a Seller that sells access to an API and keeps its money on Stellar. Most x402 Buyers pay with USDC on Base and other EVM chains, and few pay on Stellar. Without Ray, the Seller needs an EVM wallet and a facilitator on each chain, and must bridge the money to Stellar by hand.

With Ray:

1. The Seller connects its Stellar wallet to Ray's website. That wallet is the **Owner**. The Owner creates a **Unified Wallet** and gets a **Wallet ID** (`ray_…`) and one **Receiving address**, which is the same on Base Sepolia, Arbitrum Sepolia and Arc testnet.
2. The Seller adds `accepts()` and `createFacilitator()` from `@rayprotocol/x402` to its stock x402 server. Buyers pay on their own chain, and Ray's Facilitator pays the gas.
3. To withdraw, the Owner signs one Stellar transaction that calls `RayRouter.withdraw`. `RayRouter` sends one Circle CCTP message per chain. On each chain, `RayFactory` receives the message and burns the USDC through CCTP Fast Transfer to a Stellar address. Ray's Relayer carries each step and pays every fee.

Ray never holds the money. `RayRouter`, `RayFactory` and `RayAccount` have no admin and no upgrade function, and every step is open to anyone, so an Owner can finish a Withdrawal without Ray. The design is in [`docs/ray.md`](docs/ray.md), the terms in [`GLOSSARY.md`](GLOSSARY.md) and the decisions in [`docs/adr`](docs/adr).

## Run Ray end to end

One script runs the whole flow on testnet. The example Buyer pays the example paid API 1 USDC on each of the three chains, then the Owner withdraws from all three chains to Stellar through the Relayer. The script prints an explorer link for every transaction and saves them in [`scripts/demo/results/run.json`](scripts/demo/results/run.json).

You need [Vite+](https://viteplus.dev) (`vp`), Node.js 23.6 or later, [Foundry](https://getfoundry.sh) (`cast`), `jq` and `curl`.

```sh
vp install
scripts/demo/setup.sh   # a wizard: creates the keys and funds the accounts
vp run demo             # pays on three chains, then withdraws to Stellar
```

`scripts/demo/setup.sh` creates each missing testnet key in its git-ignored file. It funds the two Stellar accounts with friendbot and adds the Owner's USDC trustline. Then it opens each faucet that is still needed and waits until the gas and the Buyer's USDC arrive. It skips each step that is already done.

`vp run demo` then does these steps:

1. It applies the migrations to the local D1 database. It issues an API key for the Owner in that database and saves it in `scripts/demo/.env`. The next run uses the same key.
2. It starts the Facilitator (port 8787) and the Relayer (port 8788) with `cf dev`, unless they already answer. Then it starts the example paid API (port 4021), which pays Unified Wallet 0 of the Owner at a price of $1. It stops them when it ends.
3. It runs the example Buyer on Base Sepolia, Arbitrum Sepolia and Arc testnet. The Buyer checks that each Receiving address balance went up by the price.
4. It asks the Relayer for a quote with one Leg per chain. It checks the quote with `checkQuote`, signs it with `OWNER_SECRET`, submits it, and follows the Withdrawal until it is Done, Partly done or Failed.

The script exits with an error unless the Withdrawal is Done. `--index 1` uses Unified Wallet 1, and `--price '$2'` changes the price. A Leg needs at least 1 USDC.

## Recorded run

`vp run demo` ran on Dec 19, 2026 at 17:14 UTC, with the code of this branch on top of commit `5a9275f`. The Withdrawal was **Done**: every Leg Arrived.

- Owner [`GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP`](https://stellar.expert/explorer/testnet/account/GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP), which is also the recipient.
- Unified Wallet 0, `ray_rdh2aj4khsfpktd6epzdntgfszuklo5a`, Receiving address `0xe807138d58d3fdD0fF9Fab6bcf0751bB291878FB` on all three chains.

| Step                                            | Chain            | Transaction                                                                                                                                                                       |
| ----------------------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| x402 payment, 1 USDC                            | Base Sepolia     | [`0x05dfd1c107889d8981b2b3122da1d936f28499f8a76ee933401c85ae3968908c`](https://sepolia.basescan.org/tx/0x05dfd1c107889d8981b2b3122da1d936f28499f8a76ee933401c85ae3968908c)        |
| x402 payment, 1 USDC                            | Arbitrum Sepolia | [`0xc18c4f41bdf3d4ab36c6fb9c25e4fd44401f89fd4a3268701c745c3f7d46aed7`](https://sepolia.arbiscan.io/tx/0xc18c4f41bdf3d4ab36c6fb9c25e4fd44401f89fd4a3268701c745c3f7d46aed7)         |
| x402 payment, 1 USDC                            | Arc testnet      | [`0x3537bc26ee30af204b6fa6abadf5558f6258b2aeefbd46cd5de51448e91fca49`](https://testnet.arcscan.app/tx/0x3537bc26ee30af204b6fa6abadf5558f6258b2aeefbd46cd5de51448e91fca49)         |
| `RayRouter.withdraw`, fee-bumped by the Relayer | Stellar testnet  | [`bca8935c3bba1d1b560263533847ee72b17827cff89bcd04d7ae8249e0b952d1`](https://stellar.expert/explorer/testnet/tx/bca8935c3bba1d1b560263533847ee72b17827cff89bcd04d7ae8249e0b952d1) |
| `receiveMessage`, Leg of 2 USDC burned          | Base Sepolia     | [`0x4af3dbd24628b66917a21c0626281f7a4ea9c757cd9e355ac8d854bd473d47be`](https://sepolia.basescan.org/tx/0x4af3dbd24628b66917a21c0626281f7a4ea9c757cd9e355ac8d854bd473d47be)        |
| `mint_and_forward` of the Base Sepolia Leg      | Stellar testnet  | [`41972525b849053c160527eef860ea7d10e06546294c02c01b941eb5e9623f35`](https://stellar.expert/explorer/testnet/tx/41972525b849053c160527eef860ea7d10e06546294c02c01b941eb5e9623f35) |
| `receiveMessage`, Leg of 1 USDC burned          | Arbitrum Sepolia | [`0x166565fc02e08d6370966ba7966fb3778d32d37f93f4b8c4cd9800481485623f`](https://sepolia.arbiscan.io/tx/0x166565fc02e08d6370966ba7966fb3778d32d37f93f4b8c4cd9800481485623f)         |
| `mint_and_forward` of the Arbitrum Sepolia Leg  | Stellar testnet  | [`38d5691805320e3fffa459314bd16752e6bc47fec95eaedb845566f01bc7d612`](https://stellar.expert/explorer/testnet/tx/38d5691805320e3fffa459314bd16752e6bc47fec95eaedb845566f01bc7d612) |
| `receiveMessage`, Leg of 1 USDC burned          | Arc testnet      | [`0x30ca11d10dcce75ecc948de16a0d933db55aae77fa5159d8c3f84e3a31c89443`](https://testnet.arcscan.app/tx/0x30ca11d10dcce75ecc948de16a0d933db55aae77fa5159d8c3f84e3a31c89443)         |
| `mint_and_forward` of the Arc testnet Leg       | Stellar testnet  | [`1aa8a72abd6ef9a59fbd43f788460d40a1951a5ef9baa93c0303255f03b9559a`](https://stellar.expert/explorer/testnet/tx/1aa8a72abd6ef9a59fbd43f788460d40a1951a5ef9baa93c0303255f03b9559a) |

The Base Sepolia Leg moved 2 USDC. An earlier attempt stopped after its Base Sepolia payment ([`0x24cec1fd3f9f59304b21c514b6d2a528883477884cb736a334e023f6f91361a1`](https://sepolia.basescan.org/tx/0x24cec1fd3f9f59304b21c514b6d2a528883477884cb736a334e023f6f91361a1)), because the Buyer couldn't write its results file. That 1 USDC stayed in the Unified Wallet, and this run withdrew it with the new payment. Each `receiveMessage` also burns the Leg through CCTP, so one EVM transaction covers both steps.

Earlier runs are recorded too:

- The day-1 checks, the spike that proved Circle carries Ray's messages, and the deploys: [`docs/research/build-facts.md`](docs/research/build-facts.md).
- A payment to a Receiving address with no code on each chain (day-1 check 4): [`examples/buyer/results/payments.json`](examples/buyer/results/payments.json).
- Withdrawals from the command line: [`apps/relayer/results/base-sepolia.json`](apps/relayer/results/base-sepolia.json) (Base Sepolia only), [`three-chains.json`](apps/relayer/results/three-chains.json) (Done on three chains) and [`partly-done.json`](apps/relayer/results/partly-done.json) (one Leg asked for more than the balance and Failed, and its money stayed).

## Contract addresses

Ray's contracts on testnet. `RayFactory` and the `RayAccount` implementation have the same address on each EVM chain, because `RayFactory` is deployed with CREATE2 from the same bytecode ([ADR 0005](docs/adr/0005-rayfactory-address-is-pinned-by-its-bytecode.md)). `RayFactory` deploys the `RayAccount` implementation in its constructor. Each Receiving address is a minimal clone of that implementation. The deploy transactions are in [`docs/research/build-facts.md`](docs/research/build-facts.md#testnet-deployments).

| Contract                    | Chain            | Address                                                                                                                                                                 |
| --------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RayRouter`                 | Stellar testnet  | [`CD4MVQGHHMAZZU5LVBJCVXGZDM34K4XDGSV6MSZ2YXQ3KDA5R5ZIPTTA`](https://stellar.expert/explorer/testnet/contract/CD4MVQGHHMAZZU5LVBJCVXGZDM34K4XDGSV6MSZ2YXQ3KDA5R5ZIPTTA) |
| `RayFactory`                | Base Sepolia     | [`0x79aD1053391E3aDff27206E4dF113AdBfbf166D3`](https://sepolia.basescan.org/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3)                                         |
| `RayFactory`                | Arbitrum Sepolia | [`0x79aD1053391E3aDff27206E4dF113AdBfbf166D3`](https://sepolia.arbiscan.io/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3)                                          |
| `RayFactory`                | Arc testnet      | [`0x79aD1053391E3aDff27206E4dF113AdBfbf166D3`](https://testnet.arcscan.app/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3)                                          |
| `RayAccount` implementation | Base Sepolia     | [`0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a`](https://sepolia.basescan.org/address/0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a)                                         |
| `RayAccount` implementation | Arbitrum Sepolia | [`0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a`](https://sepolia.arbiscan.io/address/0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a)                                          |
| `RayAccount` implementation | Arc testnet      | [`0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a`](https://testnet.arcscan.app/address/0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a)                                          |

Ray calls Circle's CCTP V2 contracts: `MessageTransmitterV2` `0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275` on each EVM chain, and on Stellar testnet the MessageTransmitter `CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY`, the TokenMessengerMinter `CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP` and the CctpForwarder `CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ`. The Circle addresses and `RayRouter` are constants in [`packages/core/lib/chains.ts`](packages/core/lib/chains.ts). The address of `RayFactory` is in [`packages/core/lib/ray-factory.json`](packages/core/lib/ray-factory.json), and core computes the `RayAccount` implementation from it.

## Run each part

| Part                                             | What it is                                                                                | How to run it                                                           |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| [`apps/app`](apps/app/README.md)                 | The website: sign in with a Stellar wallet, Unified Wallets, API keys, balances, withdraw | `vp run dev` in `apps/app`, then http://localhost:5173                  |
| [`apps/facilitator`](apps/facilitator/README.md) | Ray's x402 Facilitator, a Cloudflare Worker                                               | `vp run dev` in `apps/facilitator`, on port 8787                        |
| [`apps/relayer`](apps/relayer/README.md)         | Ray's Relayer, a Cloudflare Worker, and a command line that withdraws                     | `vp run dev` or `vp run withdraw` in `apps/relayer`                     |
| [`examples`](examples/README.md)                 | A Seller's paid API and a Buyer, with stock x402 packages                                 | `vp run start` in `examples/paid-api`, `vp run buy` in `examples/buyer` |
| [`packages`](packages/README.md)                 | `core` (the business logic), `db`, the adapters and the Seller's SDK `@rayprotocol/x402`  | `vp test` at the root                                                   |
| [`contracts/evm`](contracts/evm)                 | `RayFactory` and `RayAccount` (Solidity, Foundry)                                         | `forge test` in `contracts/evm`                                         |
| [`contracts/stellar`](contracts/stellar)         | `RayRouter` (Rust, Soroban)                                                               | `cargo test` in `contracts/stellar`                                     |

Run `vp run db:migrate:local` at the root once before you start a Worker. The website, the Facilitator and the Relayer share one local D1 database in `.cloudflare/state`. `vp run ready` runs every TypeScript check that CI runs.

## Environment variables

Each file is git-ignored. `scripts/demo/setup.sh` writes the keys that the demo needs, and the other wizards are [`examples/fund-testnets.sh`](examples/fund-testnets.sh) and [`apps/relayer/bin/fund.sh`](apps/relayer/bin/fund.sh). Use testnet keys only.

| File                         | Variable                                                                  | What it is                                                                                                  |
| ---------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `apps/facilitator/.dev.vars` | `FACILITATOR_PRIVATE_KEY`                                                 | Pays the gas of each payment on the three chains. Arc pays gas in USDC                                      |
| `apps/relayer/.env`          | `RELAYER_STELLAR_SECRET`                                                  | Ray's fee account on Stellar. It fee-bumps the Owner's transaction and pays for `mint_and_forward`          |
| `apps/relayer/.env`          | `RELAYER_EVM_PRIVATE_KEY`                                                 | Pays the gas of `receiveMessage` on each chain                                                              |
| `apps/relayer/.env`          | `OWNER_SECRET`                                                            | The Owner's Stellar secret key, for `vp run demo` and `vp run withdraw` only. It signs `RayRouter.withdraw` |
| `apps/relayer/.env`          | `BASE_SEPOLIA_RPC_URL`, `ARBITRUM_SEPOLIA_RPC_URL`, `ARC_TESTNET_RPC_URL` | Optional. The public RPC of each chain is the default                                                       |
| `apps/app/.dev.vars`         | `SEP10_SIGNING_KEY`, `SESSION_SECRET`                                     | Signs the SEP-10 challenges and the Owners' sessions                                                        |
| `examples/paid-api/.env`     | `RAY_API_KEY`, `WALLET_ID`                                                | The Seller's API key and Wallet ID, from the website                                                        |
| `examples/paid-api/.env`     | `FACILITATOR_URL`, `PRICE`                                                | Optional. `http://localhost:8787` and `$0.01` are the defaults                                              |
| `examples/buyer/.env`        | `BUYER_PRIVATE_KEY`                                                       | The Buyer's EVM key. It holds the USDC that it pays with                                                    |
| `examples/buyer/.env`        | `API_URL`                                                                 | Optional. `http://localhost:4021/weather` is the default                                                    |
| `scripts/demo/.env`          | `RAY_API_KEY`                                                             | Written by `vp run demo`: the Owner's API key in the local database                                         |

The Workers read their RPC URLs (`STELLAR_RPC_URL`, `BASE_SEPOLIA_RPC_URL`, `ARBITRUM_SEPOLIA_RPC_URL`, `ARC_TESTNET_RPC_URL`) from `cloudflare.config.ts`. The website reads `VITE_FACILITATOR_URL` and `VITE_RELAYER_URL` at build time.

## Unfinished or mocked

- **Testnet only.** Ray knows only Base Sepolia, Arbitrum Sepolia, Arc testnet and Stellar testnet. It has no mainnet addresses, and the contracts have had no audit.
- **Local Workers.** The demo runs the Facilitator and the Relayer on this computer with `cf dev` and a local D1 database. This README records no deployed Facilitator, Relayer or website. The Relayer makes many RPC calls per Withdrawal, so a deployed Relayer needs the Workers Paid plan.
- **No sign-in in the demo.** The demo issues the Owner's API key straight into the local database with core's Owner service. A Seller gets its key from the website after it signs a SEP-10 challenge with a browser wallet, and a script can't use a browser wallet. The website itself has no automated tests and was checked by hand.
- **The Owner's key is in a file.** The demo and `vp run withdraw` sign with `OWNER_SECRET`. A real Owner signs in its own wallet on the website's Withdraw page.
- **A price of $1.** Each Leg must move at least 1 USDC, so the demo sets the price to $1. The example paid API asks $0.01 by default.
- **Receiving addresses that have code.** Earlier Withdrawals deployed the demo's Receiving address, so the Buyer runs with `--allow-code`. A payment to an address with no code is the recorded day-1 check 4 above.
- **The command line doesn't retry.** The Relayer Worker tries a Leg again after a gas, RPC or network error. `vp run withdraw` stops that Leg, and the next run carries it on from the saved file ([#24](https://github.com/ray-protocol/ray/issues/24)).
- **How the hackathon judges run the demo** is still open.

Nothing in the demo is mocked: it uses the real chains, Circle's Iris sandbox and Ray's contracts above. Fakes appear only in the automated tests, in place of the chains, Stellar RPC and Iris.
