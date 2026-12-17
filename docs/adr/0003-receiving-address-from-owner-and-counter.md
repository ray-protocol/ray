# A Receiving address depends only on the Owner and a counter

The CREATE2 salt of a Receiving address is derived from the Owner's Stellar address and the Unified Wallet's number (0, 1, 2, …), with no random part. Anyone can rebuild every Unified Wallet of an Owner from public data, so there is no backup file, and losing Ray's database can't strand funds.

## Considered Options

- **A random salt plus a backup file:** rejected. If Ray's database and the Seller's file were both lost, nobody could deploy the address, and its USDC would be stuck there.

## Consequences

- Anyone who knows an Owner's Stellar address can list all of its Receiving addresses and their balances.
