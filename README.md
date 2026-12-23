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

## Try it on testnet

Ray runs on testnet at [testnet-app.useray.xyz](https://testnet-app.useray.xyz). Its Facilitator is `https://testnet-facilitator.useray.xyz`.

1. Sign in at [testnet-app.useray.xyz](https://testnet-app.useray.xyz) with a Stellar wallet set to Testnet, such as Freighter. Add a USDC trustline to the account, because Withdrawals pay USDC to it.
2. Create a Unified Wallet and an API key. Copy the key when the app shows it: Ray shows it only once.
3. Install the SDK in your x402 server and give it the Facilitator's URL and your key:

   ```sh
   npm i @rayprotocol/x402
   ```

   Each Unified Wallet's page has the code to copy, with its Wallet ID and the Facilitator's URL. [`examples/paid-api`](examples/paid-api) is a working server, and [`examples/buyer`](examples/buyer) pays it with stock x402 clients on Base Sepolia, Arbitrum Sepolia, Arc testnet and Stellar testnet. [`examples/README.md`](examples/README.md) tells how to run them.

4. On the Withdraw page, choose the Unified Wallet, review the amounts and sign once. Each chain must hold at least 1 USDC to be in the Withdrawal.

[`docs/recorded-runs.md`](docs/recorded-runs.md) links each transaction of the recorded runs, including a run on the live site. To run Ray on your own computer, read [`docs/development.md`](docs/development.md).

## Contracts

The two EVM contracts have the same address on each chain. [`docs/contracts.md`](docs/contracts.md) gives the deploy transactions and Circle's contracts.

| Contract                    | Address                                                                                                                                                                                                                                                                                                                                            |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RayRouter`                 | `CD4MVQGHHMAZZU5LVBJCVXGZDM34K4XDGSV6MSZ2YXQ3KDA5R5ZIPTTA` on [Stellar testnet](https://stellar.expert/explorer/testnet/contract/CD4MVQGHHMAZZU5LVBJCVXGZDM34K4XDGSV6MSZ2YXQ3KDA5R5ZIPTTA)                                                                                                                                                         |
| `RayFactory`                | `0x79aD1053391E3aDff27206E4dF113AdBfbf166D3` on [Base Sepolia](https://sepolia.basescan.org/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3), [Arbitrum Sepolia](https://sepolia.arbiscan.io/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3), [Arc testnet](https://testnet.arcscan.app/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3) |
| `RayAccount` implementation | `0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a` on [Base Sepolia](https://sepolia.basescan.org/address/0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a), [Arbitrum Sepolia](https://sepolia.arbiscan.io/address/0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a), [Arc testnet](https://testnet.arcscan.app/address/0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a) |

## Not finished

- Ray runs on testnet only. It has no mainnet addresses, and the contracts have had no audit.
- The Withdraw page can show a Leg as not arrived when its USDC did arrive. The live run's Arbitrum Sepolia Leg was minted, but the Relayer did not save the mint ([#67](https://github.com/ray-protocol/ray/issues/67)).
- The app serves no `stellar.toml`. Sign-in on the app's own page works, but a wallet that looks for the file does not find it.
- The docs site is in [`apps/docs`](apps/docs), a Mintlify project with the Quickstart and the Testnet reference. It is not published at `docs.useray.xyz` yet, and Concepts, the SDK reference, the Facilitator API, Withdraw and Examples are not written ([#51](https://github.com/ray-protocol/ray/issues/51)).
- Most of the website's pages have no automated tests. The app's tests cover its withdrawal server functions, the Relayer's Durable Object and how the Withdraw page shows a Withdrawal.

Nothing in the recorded runs is mocked. They use the real chains, Circle's Iris sandbox and the contracts above. Only the automated tests use fakes.

## More

- [`docs/development.md`](docs/development.md): how to run each part, and the environment variables
- [`apps/docs`](apps/docs): the docs site, with the Quickstart and the Testnet reference
- [`docs/recorded-runs.md`](docs/recorded-runs.md): the transactions of each recorded run
- [`docs/contracts.md`](docs/contracts.md): the contracts and their deploys
- [`docs/ray.md`](docs/ray.md): the design
- [`GLOSSARY.md`](GLOSSARY.md): the terms
- [`docs/adr`](docs/adr): the decisions
