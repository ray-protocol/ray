# A Unified Wallet's Stellar Receiving address is a RayAccount that RayController deploys

On Stellar, each Unified Wallet is paid at its own C… address: the contract ID of a `RayAccount` that `RayController` deploys with the Wallet ID's 16 bytes, padded to 32, as the salt. A Soroban contract ID depends only on the network, the deployer and the salt (as in ADR 0008), so the SDK computes the address from the Wallet ID alone, like the EVM address from CREATE2. USDC can be paid to it before the contract exists: on Dec 22, 2026, a transfer on testnet through the native asset's SAC to a contract ID with no contract succeeded, and `balance` read it back. On the same day the check was run with Circle's testnet USDC: a `transfer` of 1 USDC to a contract ID with no contract succeeded, and `balance` returned 10,000,000 (see `docs/research/build-facts.md`).

`RayController` computes the salt from the Owner's key and the number, never from input, so nobody can deploy an Owner's address for another Owner. It deploys the `RayAccount` in the first Withdrawal with a Stellar Leg. A `RayAccount` has one function, `pay(to, amount)`, that only `RayController` can call, with no admin and no upgrade. The Owner approves a Withdrawal with one transaction to `RayController.withdraw`: it runs the Stellar Leg and calls `RayRouter.withdraw` for the EVM Legs, inside the same `owner.require_auth()`. `RayController`'s ID is fixed by RayRouter's deployer and salt 2. Salt 1 can't be used: before RayRouter's real deploy, the same Wasm was deployed with salt 1 as a test, and that unused instance still holds the ID (`docs/research/build-facts.md`).

## Considered Options

- **A muxed M… address (the Owner's G… address plus the number as mux ID):** rejected. A Wallet ID is a hash, so the SDK can't build the M… address from it. All of an Owner's Unified Wallets would share one balance that the Owner can spend outside Ray. The x402 facilitators compare the transfer event's `to` with `payTo`, and the event holds only the G… part, so they reject an M… `payTo`.
- **The Stellar Leg inside `RayRouter.withdraw`:** rejected. Any change to RayRouter's code changes its ID, which moves RayFactory and every EVM Receiving address (ADR 0008).
- **Two transactions, one for the Stellar Leg and one for the EVM Legs:** rejected. The Owner would sign twice for one Withdrawal.

## Consequences

- A stock x402 facilitator accepts a C… `payTo`, so x402.org's and CDP's can settle Stellar payments too, once the address has a USDC balance entry. They refuse the first payment to a new Stellar Receiving address: that payment creates the entry, and its fee is above their limit. Send any USDC amount to the address once from a funded account first.
- A contract holds USDC without a trustline.
- The Stellar Leg moves USDC with no Circle step and no `maxFee`. One under $1 or above the balance fails on its own, with an event, and the EVM Legs still run.
- The Relayer and `checkQuote` accept one `RayController.withdraw` call in place of `RayRouter.withdraw`.
- `RayController` holds the hash of `RayAccount`'s Wasm as a constant, and the Wasm it deploys is committed next to `RayAccount`'s source. A Rust test checks that the hash is the hash of that file.
- `RayController` has no admin and no upgrade, like `RayRouter`. A new `RayAccount` or `RayController` code needs a new salt, and that moves every Stellar Receiving address. Freeze both before real Unified Wallets exist.
- `RayController` calls `RayRouter.withdraw` only when the Withdrawal has EVM Legs, because `RayRouter` refuses a Withdrawal with none.
