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

## Recorded run

`vp run demo` ran on Dec 19, 2026. The Withdrawal is Done, and each Leg arrived on Stellar. [`docs/demo.md`](docs/demo.md#recorded-run) gives the Owner, the Unified Wallet and the earlier runs.

| Step                 | Chain            | Transaction                                                                                                                    |
| -------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| x402 payment         | Base Sepolia     | [`0x05dfd1c1…908c`](https://sepolia.basescan.org/tx/0x05dfd1c107889d8981b2b3122da1d936f28499f8a76ee933401c85ae3968908c)        |
| x402 payment         | Arbitrum Sepolia | [`0xc18c4f41…aed7`](https://sepolia.arbiscan.io/tx/0xc18c4f41bdf3d4ab36c6fb9c25e4fd44401f89fd4a3268701c745c3f7d46aed7)         |
| x402 payment         | Arc testnet      | [`0x3537bc26…ca49`](https://testnet.arcscan.app/tx/0x3537bc26ee30af204b6fa6abadf5558f6258b2aeefbd46cd5de51448e91fca49)         |
| `RayRouter.withdraw` | Stellar testnet  | [`bca8935c…52d1`](https://stellar.expert/explorer/testnet/tx/bca8935c3bba1d1b560263533847ee72b17827cff89bcd04d7ae8249e0b952d1) |
| Burn, 2 USDC         | Base Sepolia     | [`0x4af3dbd2…47be`](https://sepolia.basescan.org/tx/0x4af3dbd24628b66917a21c0626281f7a4ea9c757cd9e355ac8d854bd473d47be)        |
| Mint on Stellar      | Stellar testnet  | [`41972525…3f35`](https://stellar.expert/explorer/testnet/tx/41972525b849053c160527eef860ea7d10e06546294c02c01b941eb5e9623f35) |
| Burn, 1 USDC         | Arbitrum Sepolia | [`0x166565fc…623f`](https://sepolia.arbiscan.io/tx/0x166565fc02e08d6370966ba7966fb3778d32d37f93f4b8c4cd9800481485623f)         |
| Mint on Stellar      | Stellar testnet  | [`38d56918…d612`](https://stellar.expert/explorer/testnet/tx/38d5691805320e3fffa459314bd16752e6bc47fec95eaedb845566f01bc7d612) |
| Burn, 1 USDC         | Arc testnet      | [`0x30ca11d1…9443`](https://testnet.arcscan.app/tx/0x30ca11d10dcce75ecc948de16a0d933db55aae77fa5159d8c3f84e3a31c89443)         |
| Mint on Stellar      | Stellar testnet  | [`1aa8a72a…559a`](https://stellar.expert/explorer/testnet/tx/1aa8a72abd6ef9a59fbd43f788460d40a1951a5ef9baa93c0303255f03b9559a) |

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
- The demo pays to a Receiving address that earlier Withdrawals deployed. The payment to an address with no code is an [earlier record](docs/demo.md#earlier-runs).
- `vp run withdraw` doesn't try a Leg again after an RPC or gas error ([#24](https://github.com/ray-protocol/ray/issues/24)). The Relayer Worker does.
- The website has no automated tests.
- How the hackathon judges run the demo is not decided.

Nothing in the demo is mocked. It uses the real chains, Circle's Iris sandbox and the contracts above. Only the automated tests use fakes.

## More

- [`docs/development.md`](docs/development.md): how to run each part, and the environment variables
- [`docs/demo.md`](docs/demo.md): the demo step by step, and the recorded runs
- [`docs/contracts.md`](docs/contracts.md): the contracts and their deploys
- [`docs/ray.md`](docs/ray.md): the design
- [`GLOSSARY.md`](GLOSSARY.md): the terms
- [`docs/adr`](docs/adr): the decisions
