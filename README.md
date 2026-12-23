<div align="center">
  <img height="160" width="128" src="assets/logomark.svg" />

  <h1 style="margin-top:20px;">Ray Protocol</h1>
</div>

**Get paid in any stablecoin, on any chain. Keep the money on Stellar.**

Ray lets merchants and API providers accept agentic payments natively on any chain and settle them to one Stellar wallet. No extra wallets, no gas, no manual bridging. Buyers pay natively with the client they already use, with no plugin or extension.

## Why

Most agentic payments happen on EVM chains, and only a few on Stellar ([x402stats](https://x402stats.io/), [Rail402 Explorer](https://explorer.rail402.dev/)). A provider that accepts only Stellar misses most buyers. To accept the rest, it needs a wallet with gas, a facilitator and a bridge on every chain. Ray replaces all three.

## Why Stellar

- **USDC settles on Stellar.** Ray burns USDC on each EVM chain with Circle CCTP and mints it on Stellar, so the Seller ends with native USDC in one Stellar account.
- **One Stellar signature.** The Owner signs in with SEP-10 and approves a Withdrawal with one Stellar transaction. The Relayer fee-bumps it, so the Owner pays no XLM.
- **Soroban holds the rules.** `RayController` and `RayRouter` run the Withdrawal in one transaction, and each Stellar Receiving address is a `RayAccount` contract with no admin and no upgrade.
- **Stellar needs buyers.** Stellar sees [3 to 14 x402 payments a day](docs/research/market-and-prior-art.md). Ray lets Buyers on Base, Arbitrum and Arc pay Stellar Sellers with the client they already use.

## How it works

1. **Sign in** with a Stellar wallet and get a payment address on every chain Ray supports.
2. **Accept payments.** Add the Ray SDK to your server. Buyers pay with their own client, and Ray pays the gas.
3. **Withdraw** with one Stellar signature. Ray bridges every balance to Stellar and pays every fee.

Ray is non-custodial. The contracts have no admin and no upgrade path, and you can finish a withdrawal without Ray.

Try it on testnet at [testnet-app.useray.xyz](https://testnet-app.useray.xyz).

## How to run

The app and the Facilitator are live on testnet, so you run only a Seller's API. Needs Node 23.6 or later and [Vite+](https://viteplus.dev) (`vp`).

1. Get a Wallet ID and an API key at [testnet-app.useray.xyz](https://testnet-app.useray.xyz), as in the [Quickstart](https://docs.useray.xyz/quickstart). Put them in `examples/paid-api/.env`, copied from `.env.example`.
2. Start the API:

   ```sh
   vp install
   cd examples/paid-api && vp run start
   ```

3. Pay it from a Buyer. `examples/fund-testnets.sh` funds the Buyer:

   ```sh
   cd examples/buyer && vp run buy
   ```

Without a funded Buyer, read the [recorded run](docs/recorded-runs.md): 4 payments on 4 chains, then one Withdrawal, each with its transaction hash.

## Development

Needs Node 23.6 or later and [Vite+](https://viteplus.dev) (`vp`). The contracts also need [Foundry](https://getfoundry.sh) and the [Stellar CLI](https://developers.stellar.org/docs/tools/cli).

```sh
vp install                 # install dependencies
vp run ready               # run every TypeScript check that CI runs
vp run db:migrate:local    # create the local database
examples/fund-testnets.sh  # create and fund the testnet keys, except the Relayer's
```

Start the Facilitator (port 8787) and the app (port 5173), each in its own terminal:

```sh
cd apps/facilitator && vp run dev
cd apps/app && vp run dev
```

[`docs/development.md`](docs/development.md) lists every environment variable. [`examples/README.md`](examples/README.md) runs a paid API and a buyer against it. Design: [`docs/ray.md`](docs/ray.md). Terms: [`GLOSSARY.md`](GLOSSARY.md). Decisions: [`docs/adr`](docs/adr).

## Contracts

Testnet deployments. Each EVM contract has the same address on every chain. Deploy transactions: [`docs/contracts.md`](docs/contracts.md).

| Contract                    | Address                                                                                                                                                                                                                                                                                                                                            |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RayRouter`                 | `CD4MVQGHHMAZZU5LVBJCVXGZDM34K4XDGSV6MSZ2YXQ3KDA5R5ZIPTTA` on [Stellar testnet](https://stellar.expert/explorer/testnet/contract/CD4MVQGHHMAZZU5LVBJCVXGZDM34K4XDGSV6MSZ2YXQ3KDA5R5ZIPTTA)                                                                                                                                                         |
| `RayFactory`                | `0x79aD1053391E3aDff27206E4dF113AdBfbf166D3` on [Base Sepolia](https://sepolia.basescan.org/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3), [Arbitrum Sepolia](https://sepolia.arbiscan.io/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3), [Arc testnet](https://testnet.arcscan.app/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3) |
| `RayAccount` implementation | `0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a` on [Base Sepolia](https://sepolia.basescan.org/address/0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a), [Arbitrum Sepolia](https://sepolia.arbiscan.io/address/0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a), [Arc testnet](https://testnet.arcscan.app/address/0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a) |

## Roadmap

Goal: any buyer pays in any stablecoin, on any chain, over any agentic payment protocol. Ray settles it all to one Stellar wallet.

**Today, on testnet:** x402 payments in USDC on Base, Arbitrum, Arc and Stellar, bridged with Circle CCTP. Nothing in it is mocked.

**Next:**

- **Protocols:** [MPP](https://developers.stellar.org/docs/build/agentic-payments/mpp), next to x402.
- **Stablecoins:** USDT0, USDe, PYUSD, EURC and more.
- **Bridges:** LayerZero and Axelar, next to Circle CCTP.
- **Chains:** more EVM chains, and chains beyond EVM.
- **Mainnet,** after an audit of the contracts.

Open work is in [GitHub Issues](https://github.com/ray-protocol/ray/issues).

## License

[Apache License 2.0](LICENSE).
