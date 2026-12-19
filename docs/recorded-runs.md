# Recorded runs

## Dec 19, 2026

`vp run demo` ran on Dec 19, 2026 at 17:14 UTC, on commit `5a9275f` with the demo changes added. The Withdrawal is Done, and each Leg arrived on Stellar. The full record is in [`run.json`](../scripts/demo/results/run.json).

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

- The Owner is [`GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP`](https://stellar.expert/explorer/testnet/account/GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP). It is also the recipient.
- The Unified Wallet is number 0, `ray_rdh2aj4khsfpktd6epzdntgfszuklo5a`.
- Its Receiving address is `0xe807138d58d3fdD0fF9Fab6bcf0751bB291878FB` on each chain.

The Relayer fee-bumped `RayRouter.withdraw`, so the Owner paid no fee. On each chain, one `receiveMessage` transaction received the message and burned the Leg through CCTP. One `mint_and_forward` transaction on Stellar then paid each Leg to the Owner.

The Base Sepolia Leg moved 2 USDC, not 1. An earlier try paid 1 USDC on Base Sepolia ([`0x24cec1fd…61a1`](https://sepolia.basescan.org/tx/0x24cec1fd3f9f59304b21c514b6d2a528883477884cb736a334e023f6f91361a1)) and then stopped, because the Buyer could not write its results file. That USDC stayed in the Unified Wallet, and this run withdrew it.

## Earlier runs

- [`docs/research/build-facts.md`](research/build-facts.md) records the day-1 checks, the test that proved Circle carries Ray's messages, and the deploys.
- [`examples/buyer/results/payments.json`](../examples/buyer/results/payments.json) records a payment on each chain to a Receiving address with no code (day-1 check 4).
- [`apps/relayer/results`](../apps/relayer/results) records Withdrawals from `vp run withdraw`:
  - `base-sepolia.json`: one Leg from Base Sepolia.
  - `three-chains.json`: one Leg from each chain, Done.
  - `partly-done.json`: one Leg asked for more than the balance. That Leg failed and its money stayed in the Unified Wallet.
