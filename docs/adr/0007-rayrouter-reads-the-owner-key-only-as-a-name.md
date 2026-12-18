# RayRouter reads the Owner's ed25519 key only as a name

Every Wallet ID and Receiving address is derived from the Owner's 32-byte ed25519 key (ADR 0003), so `RayRouter` must put that key into each Circle message. Soroban exposes it only through `Address::to_payload`, behind soroban-sdk's `hazmat-address` feature. The SDK warns that an account's master key may not be one of its signers. We turn the feature on and use the key only to name the Owner's Unified Wallets. It never checks a signature: `owner.require_auth()` is the only authorization.

## Consequences

- A C… address has no ed25519 key, so it can't be an Owner. `owner_key` returns `None` for it.
- If an Owner removes its master key as a signer, its Unified Wallets keep the same IDs and addresses, and the Owner still approves with its current signers through `require_auth`.
