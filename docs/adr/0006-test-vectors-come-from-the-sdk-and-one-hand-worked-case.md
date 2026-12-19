# Test vectors come from the SDK, anchored by one case worked by hand

`test-vectors.json` holds the Owner, number, Owner key, Wallet ID and Receiving address cases that the TypeScript, Solidity and Rust code must agree on. The TypeScript code in `@rayprotocol/core`, which the SDK uses, generates the file (`vp run test-vectors`), and CI fails if regenerating it changes anything. So each language checks against the same cases: the SDK derives every Wallet ID and Receiving address, `RayFactory.predict` matches every Receiving address, and Rust matches every Owner key. A generated file checked by its own generator would prove nothing about the SDK itself. So one case, the day-1 spike account with number 0, was worked out by hand with `cast keccak`, `cast compute-address`, `cast create2` and Python's base32, without the SDK. `packages/core/tests/wallets.test.ts` asserts those literal values.

## Considered Options

- **Write every vector by hand:** rejected. Each new case would need the same slow hand calculation, and a hand-made mistake would fail every language at once with no clue which side is wrong.

## Consequences

- Foundry reads `.wallets` by decoding it into a struct. `vm.parseJson` gives an object's keys in alphabetical order, so the struct's fields must also be in alphabetical order.
- Later tickets add message body cases to the same file.
