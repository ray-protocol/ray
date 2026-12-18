# @rayprotocol/relayer

Carries one Withdrawal from Base Sepolia to Stellar testnet from the command line ([issue #8](https://github.com/ray-protocol/ray/issues/8)). The Owner signs one Stellar transaction, and Ray's fee account pays every fee.

```sh
cd packages/relayer
cp .env.example .env   # then fill it in, see below
vp run withdraw        # withdraws the whole balance of Unified Wallet 0 to the Owner
```

| Variable                  | What it is                                                                  |
| ------------------------- | --------------------------------------------------------------------------- |
| `OWNER_SECRET`            | The Owner's Stellar secret key. It only signs the `RayRouter.withdraw` call |
| `RELAYER_STELLAR_SECRET`  | Ray's fee account on Stellar testnet, funded by friendbot                   |
| `RELAYER_EVM_PRIVATE_KEY` | Pays the gas for `receiveMessage` on Base Sepolia                           |
| `BASE_SEPOLIA_RPC_URL`    | Optional. Defaults to `https://sepolia.base.org`                            |

The script:

1. checks that the Receiving address holds at least 1 USDC on Base Sepolia, and that a G… or M… recipient has a USDC trustline;
2. reads the Fast Transfer fee from Iris and builds the unsigned `RayRouter.withdraw` transaction, with a 5-minute limit;
3. has the Owner sign it, then fee-bumps and submits it from Ray's fee account;
4. polls Iris for the message from Stellar and calls `receiveMessage` on Base Sepolia;
5. polls Iris for the burn and calls `mint_and_forward` on Stellar.

It exits with an error if the Leg failed or if the Owner's XLM balance changed.

`--index`, `--amount` (USDC subunits, 6 decimals) and `--recipient` (G…, C… or M…) change the defaults. The script saves after every step to `results/withdrawal.json`, or the file named by `--out` (relative to this folder), and resumes from there when run again. It saves the fee-bumped transaction before sending it, so a rerun looks that transaction up instead of sending a second Withdrawal. The file of a live run is committed as evidence.
