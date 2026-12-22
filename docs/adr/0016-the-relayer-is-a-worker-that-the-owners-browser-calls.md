# The Relayer is a Worker that the Owner's browser calls, and a Durable Object carries each Withdrawal

The Relayer (`apps/relayer`) is a Cloudflare Worker with three routes: `POST /quotes`, `POST /withdrawals` and `GET /withdrawals/:id`. It also lists a Unified Wallet's Withdrawals. The Owner's browser calls it directly through `@rayprotocol/relayer-client`. Nothing in the routes needs a session: a quote reads public chain data, and a submit carries the Owner's own signature on the transaction.

`submit` accepts one kind of transaction only: one `RayController.withdraw` call (ADR 0017), which runs the Stellar Leg and calls `RayRouter.withdraw` for the EVM Legs, with the Owner as source and as `owner` argument, signed by the Owner, with a time limit of at most 5 minutes from now. Ray's fee account pays for every transaction it wraps, so the Relayer checks this before it fee-bumps. It also simulates the call, and refuses a quote that lapsed. The website runs the same check on the other side (`checkQuote`): it compares the transaction from the Relayer with the recipient, amounts and fees that it shows, and only then asks the wallet to sign.

The Relayer saves each Withdrawal in the `withdrawals` table of the shared D1 database (ADR 0014), keyed by the hash of the fee-bump transaction. It saves the fee-bumped transaction before it sends it, so a repeat of the same signed transaction finds the Withdrawal and sends nothing twice. The limit of 10 Withdrawals per Unified Wallet per 24 hours is checked in the same SQL statement as the insert, as ADR 0014 does for keys and wallets. A Unified Wallet number above 2 is refused, which keeps an Owner to 3 Unified Wallets.

One Durable Object per Withdrawal carries it. `POST /withdrawals` starts the object, and the object's alarm runs core's `advance`: send the Stellar transaction, wait for Iris, deliver each message, wait for Iris again and call `mint_and_forward`. `advance` says when to run again. The wait is 2 seconds, doubles after each run that made no progress, and stops at 60 seconds. After 20 runs with no progress Ray stops and says so in the Withdrawal's note. Errors that would fail again, such as a message that a third party already delivered, are not retried.

## Considered Options

- **The website's server functions call the Relayer:** rejected. ADR 0012 keeps an app from calling another app, and ADR 0014 rejected a service binding for the same reason.
- **The website composes the withdrawal service itself:** rejected. The Stellar fee account's secret and the EVM key that pays gas would live in the website's Worker, and a Withdrawal takes minutes, longer than a request.
- **A Cron Trigger that scans the table:** rejected. It runs at best once a minute, so each of the two waits on Iris would cost up to a minute. A Durable Object alarm runs at the time the Withdrawal needs.
- **A Queue:** rejected for now. It has no single owner for a Withdrawal, and two consumers could send `receiveMessage` for the same Leg.

## Consequences

- The Relayer's routes are open to anyone. A request costs RPC calls to Ray's providers, and a quote refused by a limit or a check costs no gas. Rate limiting by address is not built.
- A browser needs CORS to call the Relayer, so every answer allows any origin. No cookie or token crosses it.
- A Durable Object run makes many subrequests (RPC calls and Iris polls). A Workers Free plan allows 50 per run, so the Relayer needs a paid plan.
- The Relayer's fee account sends every `mint_and_forward`. Two Withdrawals in two isolates can use the same sequence number, and Stellar refuses one of them with `ERROR`. The Leg treats that as a retry.
- A Withdrawal that Stellar refuses after Ray sent it (it failed on-chain, or its sequence number or time limit was no longer valid) ends Failed, and every Leg reads Failed with Stellar's message. Nothing moved. When Stellar RPC only hasn't seen the transaction yet (`NOT_FOUND`) or is busy (`TRY_AGAIN_LATER`), the Withdrawal stays In progress and Ray looks again.
- A `mint_and_forward` whose answer never came back may have landed. Ray sends it again, and the second call fails because Circle already used the nonce. The Leg then stays Sending until Ray gives up, and its note says anyone can finish it. Ray doesn't yet look for the first mint.
- After 20 runs with no progress the Withdrawal stays In progress, because the Leg's money is in flight, not lost. Its note says that Ray stopped.
- A Durable Object has to be a class, so `functional/no-class` is off for `apps/relayer/src/relay.ts` and `index.ts`.
- `GET /health` answers `{ "status": "ok" }`.
