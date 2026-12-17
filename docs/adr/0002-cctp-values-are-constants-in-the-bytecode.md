# CCTP values are constants in the Receiving address bytecode

A Receiving address is the same on every chain only if its implementation's bytecode is the same everywhere. So the bytecode holds a table from `block.chainid` to the USDC address, and the following constants: Stellar domain 27, the Stellar CctpForwarder, TokenMessengerV2, MessageTransmitterV2 and Ray's Stellar contract (`RayRouter`). No admin can change them. A wrong value here would lose funds for good, so none of them comes from input.

## Considered Options

- **Constructor arguments per chain:** rejected. They change the init code, so the address would differ on each chain.
- **The Owner signs the forwarder address in each Withdrawal:** rejected. A wrong signed value burns USDC to an address that can't receive it.
- **An admin who can update the values:** rejected. Ray would then be able to redirect funds.

## Consequences

- Circle can upgrade the CctpForwarder in place, but if it ever moves to a new address, current Receiving addresses can't withdraw. Sellers would then need new Unified Wallets from a new factory version.
- Adding a chain means a new factory version, since the USDC table is in the bytecode.
- Ray's Stellar contract has no admin and no upgrade function, because every Receiving address trusts its messages. A fix means a new Stellar contract, a new factory and new Unified Wallets.
