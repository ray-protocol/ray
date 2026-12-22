# Stellar payments are written by Ray's Facilitator, not read from the chain

ADR 0015 reads EVM payments from Transfer logs. On Stellar, Ray's Facilitator writes a row into `payments` when it settles a payment instead. Stellar RPC keeps only about 7 days of events, so a Receiving address that nobody opened for a week would lose its history for good. The balance is still read from the chain on each page load, as on EVM.

## Considered Options

- **Read `getEvents` like ADR 0015:** rejected for now. It loses what is older than the RPC's retention window.
- **Both, the Facilitator at settlement and `getEvents` for the rest:** postponed. It closes the gap below at the cost of a second reader.

## Consequences

- A Stellar payment that x402.org's, CDP's or any other facilitator settles, or a direct transfer, shows in the balance but not in the payments list.
- The first USDC transfer to a Stellar Receiving address creates its balance entry, which cost 3.6 XLM in fees on Dec 22, 2026 (4.2 XLM in simulation). Ray's Facilitator accepts a fee up to 10 XLM and pays it, so a Buyer can pay a new address (story 13 of #31). x402.org's facilitator keeps the upstream limit of 50,000 stroops, so it refuses that first payment.
- The 10 XLM limit changes one of the upstream checks, and it applies to every Stellar settle, not only the first payment to an address. The fee comes from simulation, and the Facilitator pays it. An Owner signs in with any G… key, so one party can be the Buyer and the Seller. It can make Ray's fee account pay about 3.6 XLM for the first payment to each new Stellar Receiving address, and up to 10 XLM for a payment whose simulation costs that much, for example from a C… payer with an expensive `__check_auth`. Settles have no rate limit. Before mainnet, keep the upstream limit for an address that already has a balance entry, add a fee budget, and alert on the fee account's balance.
- If Ray can't read the ledger of a settled payment after 3 tries, or can't write the row, `/settle` still answers that the payment settled. The Worker logs one `payment_not_recorded` JSON line with the chain, transaction hash, Receiving address, sender and amount, so the row can be added by hand. Nothing adds it later.
