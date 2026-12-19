<div align="center">
  <img height="160x" width="192x" src="assets/logomark.svg" />

  <h1 style="margin-top:20px;">Ray Protocol</h1>
</div>

Ray lets a Seller with only a Stellar wallet take [x402](https://x402.org) payments in USDC on EVM chains. The Seller then moves the money to Stellar with one signature.

Ray is for a Seller that sells access to an API and keeps its money on Stellar. Most x402 Buyers pay on Base and other EVM chains. Without Ray, the Seller needs an EVM wallet and a facilitator on each chain, and must bridge the money by hand.

1. The Seller signs in to Ray's website with its Stellar wallet. That wallet is the **Owner**. The Owner gets a **Unified Wallet** with one **Receiving address** for all EVM chains.
2. The Seller adds `@rayprotocol/x402` to its x402 server. Buyers pay on their own chain, and Ray's Facilitator pays the gas.
3. To withdraw, the Owner signs one Stellar transaction. Circle CCTP carries the USDC from each chain to Stellar, and Ray's Relayer pays every fee.

Ray never holds the money. The contracts have no admin and no upgrade function, and an Owner can finish a Withdrawal without Ray. The design is in [`docs/ray.md`](docs/ray.md).

## Run the demo

You need [Vite+](https://viteplus.dev) (`vp`), Node.js 23.6 or later, [Foundry](https://getfoundry.sh) (`cast`), `jq` and `curl`.

```sh
vp install
scripts/demo/setup.sh   # creates the testnet keys and funds the accounts
vp run demo             # pays on three chains, then withdraws to Stellar
```

The Buyer pays 1 USDC on Base Sepolia, Arbitrum Sepolia and Arc testnet. Then the Owner withdraws from all three chains to Stellar. The script prints a link for each transaction. [`docs/demo.md`](docs/demo.md) tells what each step does.

[`docs/recorded-runs.md`](docs/recorded-runs.md) links each transaction of the run on Dec 19, 2026. That Withdrawal is Done, and each Leg arrived on Stellar.

## Contracts

The two EVM contracts have the same address on each chain. [`docs/contracts.md`](docs/contracts.md) gives the deploy transactions and Circle's contracts.

| Contract                    | Address                                                                                                                                                                                                                                                                                                                                            |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RayRouter`                 | `CD4MVQGHHMAZZU5LVBJCVXGZDM34K4XDGSV6MSZ2YXQ3KDA5R5ZIPTTA` on [Stellar testnet](https://stellar.expert/explorer/testnet/contract/CD4MVQGHHMAZZU5LVBJCVXGZDM34K4XDGSV6MSZ2YXQ3KDA5R5ZIPTTA)                                                                                                                                                         |
| `RayFactory`                | `0x79aD1053391E3aDff27206E4dF113AdBfbf166D3` on [Base Sepolia](https://sepolia.basescan.org/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3), [Arbitrum Sepolia](https://sepolia.arbiscan.io/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3), [Arc testnet](https://testnet.arcscan.app/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3) |
| `RayAccount` implementation | `0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a` on [Base Sepolia](https://sepolia.basescan.org/address/0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a), [Arbitrum Sepolia](https://sepolia.arbiscan.io/address/0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a), [Arc testnet](https://testnet.arcscan.app/address/0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a) |

## Not finished

- Ray runs on testnet only. It has no mainnet addresses, and the contracts have had no audit.
- The demo runs the Facilitator and the Relayer on your computer. No deployed Facilitator, Relayer or website is recorded.
- The demo has no sign-in. It puts the Owner's API key straight into the local database, and it signs with the Owner's secret key from a file. A real Owner signs in and withdraws with its own wallet on the website.
- The demo pays to a Receiving address that earlier Withdrawals deployed. The payment to an address with no code is an [earlier record](docs/recorded-runs.md#earlier-runs).
- `vp run withdraw` doesn't try a Leg again after an RPC or gas error ([#24](https://github.com/ray-protocol/ray/issues/24)). The Relayer Worker does.
- The website has no automated tests.
- How the hackathon judges run the demo is not decided.

Nothing in the demo is mocked. It uses the real chains, Circle's Iris sandbox and the contracts above. Only the automated tests use fakes.

## More

- [`docs/development.md`](docs/development.md): how to run each part, and the environment variables
- [`docs/demo.md`](docs/demo.md): the demo step by step
- [`docs/recorded-runs.md`](docs/recorded-runs.md): the transactions of each recorded run
- [`docs/contracts.md`](docs/contracts.md): the contracts and their deploys
- [`docs/ray.md`](docs/ray.md): the design
- [`GLOSSARY.md`](GLOSSARY.md): the terms
- [`docs/adr`](docs/adr): the decisions
