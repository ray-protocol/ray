# Demo

`vp run demo` runs Ray on testnet from start to end. The example Buyer pays the example paid API on Base Sepolia, Arbitrum Sepolia and Arc testnet. Then the Owner withdraws from the three chains to Stellar through the Relayer.

## Set up the accounts

```sh
scripts/demo/setup.sh
```

The wizard does these steps. It skips each step that is already done.

1. It makes each missing testnet key and writes it to its git-ignored file ([`development.md`](development.md#environment-variables)).
2. It funds the Relayer's Stellar fee account and the Owner with friendbot.
3. It adds a USDC trustline to the Owner, so that the Owner can receive USDC on Stellar.
4. It opens each faucet that is still needed, and waits for the funds. The Facilitator and the Relayer need gas on each chain. The Buyer needs 1 USDC on each chain.

## Run it

```sh
vp run demo
```

The script does these steps:

1. It applies the migrations to the local D1 database.
2. It gives the Owner an API key in that database, and writes the key to `scripts/demo/.env`. The next run uses the same key.
3. It starts the Facilitator on port 8787 and the Relayer on port 8788, unless they already answer.
4. It starts the example paid API on port 4021. The API asks $1, paid to Unified Wallet 0 of the Owner.
5. It runs the Buyer on each chain. The Buyer checks that the balance of the Receiving address goes up by the price.
6. It gets a quote from the Relayer with one Leg per chain, and checks the quote with `checkQuote`.
7. It signs the quote with `OWNER_SECRET` and sends it to the Relayer.
8. It reads the status of the Withdrawal until it is Done, Partly done or Failed.
9. It prints a link for each transaction, and saves them in [`scripts/demo/results/run.json`](../scripts/demo/results/run.json).

The script stops the servers that it started. It exits with an error if the Withdrawal is not Done.

| Option         | What it does                   |
| -------------- | ------------------------------ |
| `--index 1`    | Uses Unified Wallet 1, not 0   |
| `--price '$2'` | Sets the price of each payment |

The price is $1 because a Leg must move at least 1 USDC. The paid API asks $0.01 when you start it alone.

## Recorded run

`vp run demo` ran on Dec 19, 2026 at 17:14 UTC, on commit `5a9275f` with the demo changes added. The README lists its transactions. The full record is in [`run.json`](../scripts/demo/results/run.json).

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

## Why the demo has no sign-in

A Seller gets its API key from the website, after it signs a SEP-10 challenge in a browser wallet. A script can't use a browser wallet. So the demo makes the key with core's Owner service, straight in the local database. For the same reason, the demo signs the Withdrawal with `OWNER_SECRET`. On the website, the Owner signs on the Withdraw page in its own wallet.

The demo pays a Receiving address that earlier Withdrawals deployed, so the Buyer runs with `--allow-code`.
