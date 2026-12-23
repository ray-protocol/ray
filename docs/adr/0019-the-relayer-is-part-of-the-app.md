# The Relayer is part of the app: a Durable Object per Withdrawal and server functions behind the session

The Relayer's logic (core's relayer service) runs inside the app's Worker. The app's `src/server.ts` is the Worker entry. It exports the `WithdrawalRelay` Durable Object next to TanStack Start's handler. The Withdraw page calls the Relayer through server functions: quote, submit, status and history. Each one reads the session's Owner first, and refuses the call when the session has ended. A quote is always for the session's Owner. A submit works only when the transaction's Owner is the session's Owner, and status and history show only that Owner's Withdrawals. The app's Worker holds `RELAYER_STELLAR_SECRET` and `RELAYER_EVM_PRIVATE_KEY`.

The Relayer has one reader, the Withdraw page, so a second Worker, a host, CORS and open routes cost something and serve nobody else. The Relayer is not an API for outside developers, and `docs.useray.xyz` does not describe it. The Facilitator keeps its own accounts. Payments by Buyers and Withdrawals by Owners never share a fee account.

`submit` accepts one kind of transaction only: one `RayController.withdraw` call (ADR 0017), which runs the Stellar Leg and calls `RayRouter.withdraw` for the EVM Legs, with the Owner as source and as `owner` argument, signed by the Owner, with a time limit of at most 5 minutes from now. Ray's fee account pays for every transaction it wraps, so the Relayer checks this before it fee-bumps. It also simulates the call, and refuses a quote that lapsed. The Withdraw page runs the same check on the other side (`checkQuote`): it compares the transaction from the Relayer with the recipient, amounts and fees that it shows, and only then asks the wallet to sign.

The Relayer saves each Withdrawal in the `withdrawals` table of the shared D1 database (ADR 0014), keyed by the hash of the fee-bump transaction. It saves the fee-bumped transaction before it sends it, so a repeat of the same signed transaction finds the Withdrawal and sends nothing twice. The limit of 10 Withdrawals per Unified Wallet per 24 hours is checked in the same SQL statement as the insert, as ADR 0014 does for keys and wallets. A Unified Wallet number above 2 is refused, which keeps an Owner to 3 Unified Wallets.

One Durable Object per Withdrawal carries it. The submit starts the object, and the object's alarm runs core's `advance`: send the Stellar transaction, wait for Iris, deliver each message with `receiveMessage`, wait for Iris again and call `mint_and_forward`. `advance` says when to run again. The wait is 2 seconds, doubles after each run that made no progress, and stops at 60 seconds. After 20 runs with no progress Ray stops and says so in the Withdrawal's note. Errors that would fail again, such as a message that a third party already delivered, are not retried.

## Considered Options

- **A separate Relayer Worker that the browser calls:** we did this, and dropped it. Its routes were open to any caller from any origin, with no limit per caller, and it needed its own host and CORS.
- **JSON routes in the app behind the session cookie:** rejected. A script could call them, but nothing except the old demo needed that. They would be a second API to keep stable. Server functions have no stable wire format, which is the point.
- **A service binding from the app to the Relayer Worker:** rejected for the reason in ADR 0014: apps do not call each other.
- **The command line `vp run withdraw` and `vp run demo` on top of the app:** deleted. The Withdraw page is the one path, and it has the retries that the command line lacked.
- **A Cron Trigger that scans the table:** rejected. It runs at best once a minute, so each of the two waits on Iris would cost up to a minute. A Durable Object alarm runs at the time the Withdrawal needs.
- **A Queue:** rejected for now. It has no single owner for a Withdrawal, and two consumers could send `receiveMessage` for the same Leg.

## Consequences

- The fee account's key and the gas key now live in the same Worker as `SESSION_SECRET` and `SEP10_SIGNING_KEY`. The separate Relayer Worker had kept them apart, to limit what one leaked Worker exposes. On testnet the keys hold no value of their own. Mainnet needs this decision again, because the keys will hold real money.
- The app has two ways in: server functions and the Durable Object's alarm. `packages/README.md` says so.
- The app's Worker needs a Workers Paid plan, because a Durable Object run makes many subrequests (RPC calls and Iris polls), and a Workers Free plan allows 50 per run.
- A session lasts one hour. A Withdrawal keeps running after it ends, and the page shows it again after the Owner signs in.
- The Relayer's fee account sends every `mint_and_forward`. Two Withdrawals in two isolates can use the same sequence number, and Stellar refuses one of them with `ERROR`. The Leg treats that as a retry.
- A Withdrawal that Stellar refuses after Ray sent it (it failed on-chain, or its sequence number or time limit was no longer valid) ends Failed, and every Leg reads Failed with Stellar's message. Nothing moved. When Stellar RPC only hasn't seen the transaction yet (`NOT_FOUND`) or is busy (`TRY_AGAIN_LATER`), the Withdrawal stays In progress and Ray looks again.
- A `mint_and_forward` whose answer never came back may have landed. Ray sends it again, and the second call fails because Circle already used the nonce. The Leg then stays Sending until Ray gives up, and its note says anyone can finish it. Ray doesn't yet look for the first mint.
- After 20 runs with no progress the Withdrawal stays In progress, because the Leg's money is in flight, not lost. Its note says that Ray stopped.
- A Durable Object has to be a class, so `functional/no-class` is off for `apps/app/src/server.ts`, `apps/app/src/server/withdrawal-relay.ts` and the test Worker.
- The Relayer's tests run in `apps/app/test`. They call the plain functions behind the server functions and the Durable Object, not routes.
