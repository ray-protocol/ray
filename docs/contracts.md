# Contracts

Ray has three contracts. None of them has an admin or an upgrade function.

| Contract     | Source                                                            | What it does                                                                                     |
| ------------ | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `RayRouter`  | [`contracts/stellar/ray-router`](../contracts/stellar/ray-router) | Takes the Owner's signed `withdraw` and sends one Circle CCTP message per Leg                    |
| `RayFactory` | [`RayFactory.sol`](../contracts/evm/src/RayFactory.sol)           | Receives each message, deploys the Receiving address if it has no code, and tells it to burn     |
| `RayAccount` | [`RayAccount.sol`](../contracts/evm/src/RayAccount.sol)           | The code of each Receiving address. It burns USDC through CCTP to Stellar, and does nothing else |

Each Receiving address is a minimal clone of the `RayAccount` implementation. `RayFactory` deploys that implementation in its constructor.

## Testnet addresses

`RayFactory` has the same address on each EVM chain, because it is deployed with CREATE2 from the same bytecode ([ADR 0005](adr/0005-rayfactory-address-is-pinned-by-its-bytecode.md)). The `RayAccount` implementation has the same address too.

| Contract                    | Chain            | Address                                                                                                                                                                 | Deploy                                                                                                                         |
| --------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `RayRouter`                 | Stellar testnet  | [`CD4MVQGHHMAZZU5LVBJCVXGZDM34K4XDGSV6MSZ2YXQ3KDA5R5ZIPTTA`](https://stellar.expert/explorer/testnet/contract/CD4MVQGHHMAZZU5LVBJCVXGZDM34K4XDGSV6MSZ2YXQ3KDA5R5ZIPTTA) | [`359b8fa2…1aef`](https://stellar.expert/explorer/testnet/tx/359b8fa241e7ae1248dc1ace5fb7331cbe605b1c11820ed7e5b91e99ad1f1aef) |
| `RayFactory`                | Base Sepolia     | [`0x79aD1053391E3aDff27206E4dF113AdBfbf166D3`](https://sepolia.basescan.org/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3)                                         | [`0x0fef411d…7f99`](https://sepolia.basescan.org/tx/0x0fef411d1dea6b4b2290d1a558cfa8a927bff357b1ba4cd0815fcf9c6ad77f99)        |
| `RayFactory`                | Arbitrum Sepolia | [`0x79aD1053391E3aDff27206E4dF113AdBfbf166D3`](https://sepolia.arbiscan.io/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3)                                          | [`0xf34f6192…fc86`](https://sepolia.arbiscan.io/tx/0xf34f6192f2530411de4b91583e42a8329e115b5ff41cae7c60c5d93b32adfc86)         |
| `RayFactory`                | Arc testnet      | [`0x79aD1053391E3aDff27206E4dF113AdBfbf166D3`](https://testnet.arcscan.app/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3)                                          | [`0x0151c985…d11e`](https://testnet.arcscan.app/tx/0x0151c9850ce2041a91f133e3275787a01190ad4b5a492ccaa931f5aeb178d11e)         |
| `RayAccount` implementation | Base Sepolia     | [`0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a`](https://sepolia.basescan.org/address/0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a)                                         | The `RayFactory` deploy                                                                                                        |
| `RayAccount` implementation | Arbitrum Sepolia | [`0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a`](https://sepolia.arbiscan.io/address/0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a)                                          | The `RayFactory` deploy                                                                                                        |
| `RayAccount` implementation | Arc testnet      | [`0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a`](https://testnet.arcscan.app/address/0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a)                                          | The `RayFactory` deploy                                                                                                        |

[`build-facts.md`](research/build-facts.md#testnet-deployments) tells how each contract was built and deployed.

## Circle's contracts

Ray calls Circle CCTP V2 on testnet.

| Contract               | Chain           | Address                                                    |
| ---------------------- | --------------- | ---------------------------------------------------------- |
| `MessageTransmitterV2` | Each EVM chain  | `0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275`               |
| `TokenMessengerV2`     | Each EVM chain  | `0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA`               |
| MessageTransmitter     | Stellar testnet | `CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY` |
| TokenMessengerMinter   | Stellar testnet | `CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP` |
| CctpForwarder          | Stellar testnet | `CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ` |

## Where the code reads the addresses

- [`packages/core/lib/chains.ts`](../packages/core/lib/chains.ts) holds `RayRouter`, Circle's contracts and the USDC of each chain.
- [`packages/core/lib/ray-factory.json`](../packages/core/lib/ray-factory.json) holds the `RayFactory` address. `vp run factory-address` writes it from the build. Core computes the `RayAccount` implementation from it.
- `RayFactory` and `RayAccount` have their own constants in the bytecode ([ADR 0002](adr/0002-cctp-values-are-constants-in-the-bytecode.md)).
