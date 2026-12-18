# A Wallet ID is lowercase base32 with a keccak checksum

A Wallet ID is `ray_` plus the lowercase RFC 4648 base32, with no padding, of the 16-byte walletId followed by a 4-byte checksum: the first 4 bytes of `keccak256(walletId)`. That makes 20 bytes, which is exactly 32 base32 characters, so every Wallet ID is 36 characters long, has no padding, and has only one valid spelling. A Seller pastes it into code, where a typo would send payments to a wrong address, and the checksum lets the SDK refuse a typo before startup. keccak256 is already in every Ray language, so no new hash is needed.

## Considered Options

- **Hex of walletId with no checksum:** rejected. A typo gives another valid address with no warning.
- **Bech32 or base58check:** rejected. Each needs its own encoder in TypeScript, Solidity and Rust. Base58 IDs also vary in length, and base58check's SHA-256 checksum adds a second hash function.
- **Upper case, like Stellar strkeys:** rejected. Lower case reads better next to the `ray_` prefix and in code. Exactly one case is accepted, so every Wallet ID still has one spelling.

## Consequences

- A random typo goes undetected with probability 2⁻³².
- This is a one-way door as soon as the first Wallet ID is issued: Sellers ship Wallet IDs in their code.
