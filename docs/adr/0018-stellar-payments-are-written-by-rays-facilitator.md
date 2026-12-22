# Stellar payments are written by Ray's Facilitator, not read from the chain

ADR 0015 reads EVM payments from Transfer logs. On Stellar, Ray's Facilitator writes a row into `payments` when it settles a payment instead. Stellar RPC keeps only about 7 days of events, so a Receiving address that nobody opened for a week would lose its history for good. The balance is still read from the chain on each page load, as on EVM.

## Considered Options

- **Read `getEvents` like ADR 0015:** rejected for now. It loses what is older than the RPC's retention window.
- **Both, the Facilitator at settlement and `getEvents` for the rest:** postponed. It closes the gap below at the cost of a second reader.

## Consequences

- A Stellar payment that x402.org's, CDP's or any other facilitator settles, or a direct transfer, shows in the balance but not in the payments list.
