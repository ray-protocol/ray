# Day-1 spike

Throwaway testnet scripts that prove the Circle rails Ray depends on (issue #2, day-1 checks 1 to 3 in [docs/ray.md](../../docs/ray.md)). Results, with transaction hashes, are recorded in [docs/research/build-facts.md](../../docs/research/build-facts.md). Raw output is in `results/`.

```sh
cd spikes/day-1
vp install
vp run status      # creates the keys in .env and prints the Base Sepolia address to fund
```

Fund that address with about 0.002 ETH from a [Base Sepolia faucet](https://docs.base.org/base-chain/tools/network-faucets) and 2 USDC from [Circle's faucet](https://faucet.circle.com), then run `vp run check1` and `vp run check3`.

| Command            | What it does                                                                                                                                                                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `vp run status`    | Creates a friendbot-funded Stellar account and a Base Sepolia key in `.env` if missing, and prints balances                                                                                                                                                                                             |
| `vp run check1`    | Checks 1 and 2. A Stellar G… account calls `MessageTransmitterV2.send_message` with no USDC, twice (`min_finality_threshold` 2000 and 1000), to `SpikeReceiver` on Base Sepolia. Waits for Iris, then delivers with `receiveMessage` and tries a replay. The Stellar half runs with no Base Sepolia ETH |
| `vp run simulate1` | Dry run of check 1's delivery with no gas: simulates `receiveMessage` on Base Sepolia with the receiver's code put in place by a state override                                                                                                                                                         |
| `vp run check3`    | Check 3. Two 1 USDC Fast Transfers from Base Sepolia through `CctpForwarder`, one to the spike's G… account and one to a C… contract, with `maxFee` from Iris, then `mint_and_forward` on Stellar                                                                                                       |
| `vp test`          | Byte-layout tests for the hook data, the Withdrawal body, the CCTP header and the Iris helpers                                                                                                                                                                                                          |

The C… recipient is the Stellar Asset Contract of a throwaway asset issued by the spike account. It is a real deployed contract, and the 1 USDC sent there can't be moved out again.

Run `check1` before anything else sends from the Base Sepolia key: the attested messages are addressed to that key's first deployed contract. Both checks save after every step and resume where they stopped.

Needs Node 23.6 or later. `vpx` runs the `.ts` files. `.env` holds the two test keys and is gitignored.
