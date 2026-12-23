# The Relayer is part of the app: a Durable Object per Withdrawal and server functions behind the session

The Relayer's logic (core's relayer service) runs inside the app's Worker. The app's `src/server.ts` is the Worker entry. It exports the `WithdrawalRelay` Durable Object next to TanStack Start's handler, and one object carries each Withdrawal as ADR 0016 describes. The Withdraw page calls the Relayer through server functions, such as quote, submit, status and history. Each one starts with `requireOwner()`. A quote or a submit works only when the transaction's Owner is the session's Owner, and status and history show only that Owner's Withdrawals. The app's Worker holds `RELAYER_STELLAR_SECRET` and `RELAYER_EVM_PRIVATE_KEY`.

The Relayer has one reader, the Withdraw page, so a second Worker, a host, CORS and open routes cost something and serve nobody else. The Relayer is not an API for outside developers, and `docs.useray.xyz` does not describe it. The Facilitator keeps its own accounts. Payments by Buyers and Withdrawals by Owners never share a fee account.

## Considered Options

- **A separate Worker that the browser calls (ADR 0016):** we did this, and dropped it. Its routes were open to any caller from any origin, with no limit per caller, and it needed its own host.
- **JSON routes in the app behind the session cookie:** rejected. A script could call them, but nothing except the old demo needed that. They would be a second API to keep stable. Server functions have no stable wire format, which is the point.
- **A service binding from the app to the Relayer Worker:** rejected for the reason in ADR 0014: apps do not call each other.
- **The command line `vp run withdraw` and `vp run demo` on top of the app:** deleted. The Withdraw page is the one path, and it has the retries that the command line lacked.

## Consequences

- The fee account's key and the gas key now live in the same Worker as `SESSION_SECRET` and `SEP10_SIGNING_KEY`. ADR 0016 rejected that for blast radius. On testnet the keys hold no value of their own. Mainnet needs this decision again, because the keys will hold real money.
- The app has two ways in: server functions and the Durable Object's alarm. `packages/README.md` says so.
- The app's Worker needs a Workers Paid plan, because a Durable Object run makes many subrequests.
- A session lasts one hour. A Withdrawal keeps running after it ends, and the page shows it again after the Owner signs in.
- The tests of `apps/relayer` move to `apps/app/test`. They call the composed service and the Durable Object, not routes.
