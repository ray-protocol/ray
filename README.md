<div align="center">
  <img height="160" width="128" src="assets/logomark.svg" />

  <h1 style="margin-top:20px;">Ray Protocol</h1>
</div>

Ray lets a Seller with only a Stellar wallet take [x402](https://x402.org) payments in USDC on EVM chains. The Seller then moves the money to Stellar with one signature.

Ray is for a Seller that sells access to an API and keeps its money on Stellar. Most x402 Buyers pay on Base and other EVM chains. Without Ray, the Seller needs an EVM wallet and a facilitator on each chain, and must bridge the money by hand.

1. The Seller signs in to Ray's website with its Stellar wallet. That wallet is the **Owner**. The Owner gets a **Unified Wallet** with one **Receiving address** for all EVM chains.
2. The Seller adds `@rayprotocol/x402` to its x402 server. Buyers pay on their own chain, and Ray's Facilitator pays the gas.
3. To withdraw, the Owner signs one Stellar transaction. Circle CCTP carries the USDC from each chain to Stellar, and Ray's Relayer pays every fee.

Ray never holds the money. The contracts have no admin and no upgrade function, and an Owner can finish a Withdrawal without Ray. The design is in [`docs/ray.md`](docs/ray.md).

## Run it on your computer

You need [Vite+](https://viteplus.dev) (`vp`) and Node.js 23.6 or later. [`docs/development.md`](docs/development.md) tells how to start the website and the Facilitator, and which testnet keys each one needs. Sign in on the website with a Stellar wallet, create a Unified Wallet and an API key, let the [examples](examples/README.md) pay it, then withdraw on the Withdraw page.

[`docs/recorded-runs.md`](docs/recorded-runs.md) links each transaction of the recorded runs.

## Contracts

The two EVM contracts have the same address on each chain. [`docs/contracts.md`](docs/contracts.md) gives the deploy transactions and Circle's contracts.

| Contract                    | Address                                                                                                                                                                                                                                                                                                                                            |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RayRouter`                 | `CD4MVQGHHMAZZU5LVBJCVXGZDM34K4XDGSV6MSZ2YXQ3KDA5R5ZIPTTA` on [Stellar testnet](https://stellar.expert/explorer/testnet/contract/CD4MVQGHHMAZZU5LVBJCVXGZDM34K4XDGSV6MSZ2YXQ3KDA5R5ZIPTTA)                                                                                                                                                         |
| `RayFactory`                | `0x79aD1053391E3aDff27206E4dF113AdBfbf166D3` on [Base Sepolia](https://sepolia.basescan.org/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3), [Arbitrum Sepolia](https://sepolia.arbiscan.io/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3), [Arc testnet](https://testnet.arcscan.app/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3) |
| `RayAccount` implementation | `0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a` on [Base Sepolia](https://sepolia.basescan.org/address/0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a), [Arbitrum Sepolia](https://sepolia.arbiscan.io/address/0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a), [Arc testnet](https://testnet.arcscan.app/address/0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a) |

## Not finished

- Ray runs on testnet only. It has no mainnet addresses, and the contracts have had no audit.
- No deployed Facilitator or website is recorded. Each recorded run used Ray on a computer.
- Most of the website's pages have no automated tests. The app's tests cover its withdrawal server functions, the Relayer's Durable Object and how the Withdraw page shows a Withdrawal.
- How the hackathon judges try Ray is not decided.

Nothing in the recorded runs is mocked. They use the real chains, Circle's Iris sandbox and the contracts above. Only the automated tests use fakes.

## More

- [`docs/development.md`](docs/development.md): how to run each part, and the environment variables
- [`docs/recorded-runs.md`](docs/recorded-runs.md): the transactions of each recorded run
- [`docs/contracts.md`](docs/contracts.md): the contracts and their deploys
- [`docs/ray.md`](docs/ray.md): the design
- [`GLOSSARY.md`](GLOSSARY.md): the terms
- [`docs/adr`](docs/adr): the decisions
