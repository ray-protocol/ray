# Build facts

Facts checked on Dec 16, 2026 for building [Ray](../ray.md). Each one comes from a primary source or a live call.

## Circle CCTP V2 to Stellar

- Stellar is CCTP domain **27**. Source domains: Arbitrum Sepolia 3, Base Sepolia 6, Arc testnet 26.
- Stellar testnet contracts: TokenMessengerMinter `CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP`, MessageTransmitter `CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY`, CctpForwarder `CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ`, USDC SAC `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`.
- Stellar mainnet contracts: TokenMessengerMinter `CAE2G5Z77UP7GYPYGFOWFGW7C7J6I4YP2AFGSADRKQY62SYUFLPNFTXL`, MessageTransmitter `CACMENFFJPJMSDAJQLX4R7K3SFZIW2LJSE3R2UMLGSWHFHS353FVXAZV`, CctpForwarder `CBZL2IH7F6BIDAA3WBNXYKIXSATJGMSW7K5P5MJ6STX5RXN47TZJDF5T`, USDC SAC `CCW67TSZV3SSS2HXMBQ5JFGCKJNXKZM7UQUWUZPUTHXSTZLEO7SJMI75`.
- EVM testnet CCTP V2 (same address on every testnet): TokenMessengerV2 `0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA`, MessageTransmitterV2 `0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275`.
- The EVM side must call `depositForBurnWithHook(amount, 27, mintRecipient, burnToken, destinationCaller, maxFee, minFinalityThreshold, hookData)`. Set both `mintRecipient` and `destinationCaller` to the CctpForwarder's raw 32-byte contract ID. Plain `depositForBurn` reverts on Stellar with `HookDataTooShort`.
- hookData layout: bytes 0–23 zero, bytes 24–27 version `0` (big-endian uint32), bytes 28–31 strkey length `L` (big-endian uint32), then `L` bytes of the UTF-8 strkey string. G, C and M recipients all work. The recipient can't be the USDC token or the forwarder.
- `mint_and_forward(message: Bytes, attestation: Bytes)` can be called by anyone and is pausable. A failure reverts the whole call, so the message can be retried (for example, after a G account adds a USDC trustline). A malformed strkey fails on every retry, which loses the funds for good.
- Amounts in CCTP messages use 6 decimals. The Stellar minter multiplies by 10 to get Stellar's 7 decimals.
- Fast Transfer (`minFinalityThreshold` 1000) takes about 8 s from Base and Arbitrum. Live fees: Base→Stellar 1.3 bps, Arbitrum→Stellar 1.3 bps on testnet and 1.4 bps on mainnet, Arc→Stellar 0. Standard Transfer (2000) is free but takes 15 to 19 min from Base and Arbitrum. Arc finalizes in about 0.5 s either way.
- Fees: `GET https://iris-api-sandbox.circle.com/v2/burn/USDC/fees/{src}/{dst}` returns `minimumFee` in bps. Attestations: `GET /v2/messages/{src}?transactionHash=…`, then wait for `status: "complete"`. An EVM hash keeps its `0x`. A Stellar hash must be lowercase hex with no `0x`, or Iris answers 404 ([cctp-day-1-sources.md](cctp-day-1-sources.md#3-iris-get-v2messages27transactionhash)). For Stellar destinations `decodedMessage` address fields are null, so parse the raw `message`.
- Circle's Forwarding Service doesn't support Stellar as a destination. Someone has to call `mint_and_forward`.
- The Stellar CCTP contracts can be upgraded in place by an admin (same address) and paused. Since 1.0.0 (Apr 17, 2026) the forwarder has not been redeployed. Its links to the other contracts are fixed at construction.

Sources: [Circle Stellar contracts](https://developers.circle.com/cctp/references/stellar-contracts), [Circle Stellar guide](https://developers.circle.com/cctp/references/stellar.md), [supported chains](https://developers.circle.com/cctp/concepts/supported-chains-and-domains.md), [finality](https://developers.circle.com/cctp/concepts/finality-and-block-confirmations.md), [fees API](https://developers.circle.com/api-reference/cctp/all/get-burn-usdc-fees.md), [circlefin/stellar-cctp](https://github.com/circlefin/stellar-cctp), [stellar-cctp-demo](https://github.com/ElliotFriend/stellar-cctp-demo), [Stellar CCTP docs](https://developers.stellar.org/docs/tokens/cross-chain-transfers).

## EVM chains

| Chain            | Chain ID | USDC                                         | P-256 precompile at `0x100` |
| ---------------- | -------- | -------------------------------------------- | --------------------------- |
| Base Sepolia     | 84532    | `0x036CbD53842c5426634e7929541eC2318f3dCF7e` | Yes (live call)             |
| Arbitrum Sepolia | 421614   | `0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d` | Yes (live call)             |
| Arc testnet      | 5042002  | `0x3600000000000000000000000000000000000000` | Yes (live call, EIP-7951)   |

- Arc testnet uses USDC as gas (18 decimals natively, 6 through the ERC-20). The RPC is `https://rpc.testnet.arc.io`. The mempool drops transactions with `maxFeePerGas` under 20 gwei. Arc USDC supports EIP-3009 (EIP-712 domain `USDC`, version `2`). Faucet: https://faucet.circle.com.
- The CREATE2 deployers `0x4e59b44847b379578588920cA78FbF26c0B4956C`, `0x914d7Fec6aaC8cd542e72Bca78B30650d45643d7` and CreateX `0x0000000000FFe8B47B3e2130213B802212439497` are deployed on all three testnets (live `eth_getCode`).

Sources: [Base precompiles](https://docs.base.org/base-chain/specs/protocol/execution/evm/precompiles), [ArbOS 30](https://docs.arbitrum.io/run-arbitrum-node/arbos-releases/arbos30), [Arc connect](https://docs.arc.io/arc/references/connect-to-arc), [Arc EIP-3009](https://docs.arc.io/integrate/relayers-and-paymasters/eip-3009-relayer), [Circle CCTP addresses](https://developers.circle.com/cctp/references/contract-addresses), [USDC addresses](https://developers.circle.com/stablecoins/usdc-contract-addresses).

## x402

- The v2 TypeScript packages are `@x402/core`, `@x402/evm`, `@x402/express`, `@x402/hono` and `@x402/fetch`, at 2.34.0. Each route takes an `accepts` array of `{ scheme, price, network, payTo, maxTimeoutSeconds }`, and you register one scheme per network on `x402ResourceServer`.
- `@x402/evm` has default USDC for `eip155:84532`, `eip155:421614` and `eip155:5042002`.
- A facilitator can be self-hosted with `x402Facilitator` from `@x402/core/facilitator` plus `ExactEvmScheme` from `@x402/evm/exact/facilitator`, and it accepts any `eip155:<id>`.
- The public facilitator `x402.org/facilitator` supports only Base Sepolia among EVM chains.
- The EVM exact scheme only checks that `authorization.to == payTo`. `payTo` doesn't need code.

Sources: [x402 repo](https://github.com/x402-foundation/x402), https://x402.org/facilitator/supported.

## OpenZeppelin Solidity

- `P256` was added in 5.1. `WebAuthn` was added in 5.5. `Clones.cloneDeterministicWithImmutableArgs` was added in 5.2. The latest release is 5.6.1.
- `WebAuthn.verify` checks `type`, `challenge`, UP and UV (UV by default) and BE/BS consistency. It doesn't check `rpIdHash` or origin. `P256.verify` uses the precompile and falls back to Solidity, and it rejects high-S signatures.

Sources: [WebAuthn.sol](https://github.com/OpenZeppelin/openzeppelin-contracts/blob/v5.5.0/contracts/utils/cryptography/WebAuthn.sol), [P256.sol](https://github.com/OpenZeppelin/openzeppelin-contracts/blob/v5.5.0/contracts/utils/cryptography/P256.sol), [CHANGELOG](https://github.com/OpenZeppelin/openzeppelin-contracts/blob/master/CHANGELOG.md).

## Smart Account Kit (`smart-account-kit` 0.11.1, unaudited)

- `kit.createWallet(appName, userName)` returns `credentialId`, `publicKey` (65-byte `0x04||x||y`) and `contractId`. The key is ES256 with `userVerification: "required"`. The RP ID comes from the `rpId` option and defaults to `location.hostname`.
- The passkey's public key is stored on-chain in the smart account's signer `keyData` (the first 65 bytes). A returning login on a new device finds the wallet through the Mercury indexer and decodes the immutable birth signer. Fresh-device recovery accepts only that birth passkey.
- The kit can't sign an arbitrary challenge. Call `navigator.credentials.get` directly with the same `rpId`. The response contains `authenticatorData`, `clientDataJSON` and a DER signature, which has to be converted to low-S `r||s`.
- Fee sponsorship goes through OpenZeppelin Channels behind a relayer proxy you host. It needs an API key, which is free on testnet from https://channels.openzeppelin.com/testnet/gen.
- A C address holds USDC as a SAC balance with no trustline. The USDC issuer on testnet and mainnet is not `AUTH_REQUIRED`.
- Passkeys are bound to the RP ID domain. None of the kit, Stellar or OZ docs offer a way to recover a passkey if that domain goes away.

Sources: [smart-account-kit](https://github.com/stellar/smart-account-kit) (`src/kit.ts`, `src/kit/webauthn-ops.ts`, `src/kit/wallet-ops.ts`, `src/utils.ts`, `CHANGELOG.md`), [OZ smart accounts](https://docs.openzeppelin.com/stellar-contracts/accounts/smart-account), [OZ Relayer](https://developers.stellar.org/docs/tools/openzeppelin-relayer).

## Stellar wallet as the Owner

Checked Dec 16, 2026.

**Option 1: the wallet signs a message, and the EVM contract checks the signature.**

- SEP-53 (Final 1.0.0): the wallet signs `SHA256("Stellar Signed Message:\n" || message)` with ed25519, giving a 64-byte signature.
- Stellar Wallets Kit (`@stellar-wallets-kit/kit` 3.0.0-beta.1, or the legacy `@creit.tech/stellar-wallets-kit` 2.8.0) offers `signMessage(string)`.
  - Varial, xBull, LOBSTR, Hana and WalletConnect (optional) support it, plus others.
  - Albedo, Rabet, Ledger and Trezor don't. A Ledger works through Varial with Ledger Stellar app 6.0.0 or later.
  - The output encoding differs by wallet (base64 or hex).
- Ed25519 on EVM:
  - Base and Arbitrum have no precompile. SCL (get-smooth/crypto-lib) costs about 215K gas per check. The audit covers its Ed25519, but not the newer optimized code.
  - Arc has a native precompile at `0x1800000000000000000000000000000000000006`, `verifyEd25519(vk, message, sig)`, costing about 25K gas. It went live on testnet on Dec 7, 2026.

**Option 2: the Stellar side sends a CCTP message.**

- The Stellar MessageTransmitterV2 has a public `send_message(caller, destination_domain, recipient, destination_caller, min_finality_threshold, message_body)`.
  - It calls `caller.require_auth()`, and any G or C address can call it.
  - The message header `sender` is the caller's raw 32 bytes: the ed25519 key for G, the contract hash for C.
- On EVM, the recipient implements `handleReceiveFinalizedMessage` and `handleReceiveUnfinalizedMessage(uint32 sourceDomain, bytes32 sender, uint32 finalityThresholdExecuted, bytes messageBody)`. It must check that `msg.sender` is MessageTransmitterV2. With `destinationCaller = 0`, anyone can deliver the message.
- Each message goes to one destination domain.
- Stellar finality is 1 block, about 5 s. The default body limit is 8192 bytes.
- Iris attests generic (non-burn) messages from a Stellar G account with no USDC, and there is no fee for them. See [Day-1 checks](#day-1-checks) below.

**Passkeys:** Smart Account Kit can add Stellar Wallets Kit wallets as delegated signers next to a passkey. A classic G account can't have a passkey signer.

Sources: [SEP-53](https://github.com/stellar/stellar-protocol/blob/master/ecosystem/sep-0053.md), [Stellar Wallets Kit](https://github.com/Creit-Tech/Stellar-Wallets-Kit), [freighter PR #2815](https://github.com/stellar/freighter/pull/2815), [SCL](https://github.com/get-smooth/crypto-lib), [Arc IEd25519](https://github.com/circlefin/arc-node/blob/main/contracts/src/ed25519/IEd25519.sol), [Stellar MessageTransmitterV2](https://github.com/circlefin/stellar-cctp/blob/main/contracts/message-transmitter-v2/src/contract.rs), [IMessageHandlerV2](https://github.com/circlefin/evm-cctp-contracts/blob/master/src/interfaces/v2/IMessageHandlerV2.sol), [MessageTransmitterV2.sol](https://github.com/circlefin/evm-cctp-contracts/blob/master/src/v2/MessageTransmitterV2.sol), [Circle technical guide](https://developers.circle.com/cctp/references/technical-guide.md).

## Day-1 checks

Run on Dec 18, 2026 with the day-1 spike, which was removed after the run. Its code and raw output are at [spikes/day-1 in commit 2151bf6](https://github.com/ray-protocol/ray/tree/2151bf62d888fdb3951a70a08033a13485713263/spikes/day-1) (raw output in `results/`). Every hash below was read back from Stellar testnet RPC and Base Sepolia RPC after the run. Deeper source notes are in [cctp-day-1-sources.md](cctp-day-1-sources.md).

**Result: go for [ADR 0001](../adr/0001-owner-approves-withdrawals-with-a-cctp-message.md).** All three checks passed.

### Check 1: a message from Stellar with no USDC

- Sender: G account `GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP`, holding only friendbot XLM and no USDC. It called `MessageTransmitterV2.send_message(caller, 6, recipient, 0, threshold, body)` directly.
- Recipient: `SpikeReceiver` at [`0x1bfD4A52…6229`](https://sepolia.basescan.org/address/0x1bfD4A5235115358Bdc78Ab9bce1D0357fad6229) on Base Sepolia, deployed in [`0x562200d8…4d50`](https://sepolia.basescan.org/tx/0x562200d8387967505849eccadf3f6674e307420e42d07dce96963f32783f4d50). Destination caller 0.
- Body: a 157-byte Withdrawal body in the spec's layout (`version ‖ owner ‖ index ‖ amount ‖ maxFee ‖ recipient`).
- Iris attested both messages in about 11 s. It answered 404 for the first seconds, then `pending_confirmations`, then `complete` with `delayReason: null`. No fee was charged.
- `receiveMessage` delivered both. The receiver logged `sourceDomain` 27, `sender` = the G account's raw ed25519 key (`0x23e0d3e4…11c0`) and the exact body.
- Delivering the same message again reverts with `Nonce already used`.

| `min_finality_threshold` | Stellar `send_message`                                                                                                          | Iris nonce        | Attested after | Base `receiveMessage`                                                                                                   | Gas    |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------- | ----------------- | -------------- | ----------------------------------------------------------------------------------------------------------------------- | ------ |
| 2000                     | [`4a93d55b…2426a`](https://stellar.expert/explorer/testnet/tx/4a93d55bd8cd9ffbd9cb61feda93af8d6e6555d35e49a6c3f2a77e67cfb2426a) | `0x6eda3db1…0871` | 11.1 s         | [`0x0d75d5fd…8b21`](https://sepolia.basescan.org/tx/0x0d75d5fd17959ab022a48f9f23dd0ef1659d897b77608e2606370d408aad8b21) | 93,342 |
| 1000                     | [`b060eba5…469aa`](https://stellar.expert/explorer/testnet/tx/b060eba5a49c2ab2f9bda132d3175f74d3b34d1f94a8b83b7470a73e7d2469aa) | `0xd8ef6e0c…a7cd` | 10.9 s         | [`0xc5218af0…40bb`](https://sepolia.basescan.org/tx/0xc5218af0f0cba1c14c3a41b94519d353c89e63dc1629f77174cbe04e266140bb) | 93,325 |

### Check 2: `finalityThresholdExecuted` and the handler

- Circle gives a message from Stellar `finalityThresholdExecuted` **2000**, whether it asks for 2000 or 1000.
- Both deliveries reached **`handleReceiveFinalizedMessage`**. MessageTransmitterV2 sends any value of 2000 or more there ([MessageTransmitterV2.sol L224–244](https://github.com/circlefin/evm-cctp-contracts/blob/a92a2b4e7e6ef99bf0b05dca71780f5ec190e729/src/v2/MessageTransmitterV2.sol#L224-L244)). `RayRouter` can send with threshold 2000, and `RayFactory` gets the finalized handler.

### Check 3: Fast Transfer to G… and C… through `CctpForwarder`

- 1 USDC each from Base Sepolia, `minFinalityThreshold` 1000, `mintRecipient` and `destinationCaller` both the CctpForwarder, recipient in the hook data.
- Iris quoted 1.3 bps. Circle's formula gave a protocol fee of 130 subunits and a `maxFee` of 156, and Iris charged `feeExecuted` 130.
- Both burns were attested at `finalityThresholdExecuted` 1000, with no delay, about 6 to 7 s after the burn's block.
- `mint_and_forward` paid each recipient 9,998,700 Stellar subunits (0.99987 USDC), exactly `(1,000,000 − 130) × 10`.
- The G recipient is the spike account, which first added a USDC trustline in [`9eecd8cc…e14a`](https://stellar.expert/explorer/testnet/tx/9eecd8cc1acde5c83e000725a99f772283293b035a460192a23bf35afc13e14a).
- The C recipient is the Stellar Asset Contract of a throwaway asset, deployed in [`57dd8f2c…5f48`](https://stellar.expert/explorer/testnet/tx/57dd8f2cad4fe2e7381d4015de8c6cdce2f02944896830511b52e1d3e4285f48).

| Recipient         | Base `approve`                                                                                                           | Base `depositForBurnWithHook`                                                                                           | Stellar `mint_and_forward`                                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| G `GAR6BU7E…A3PP` | [`0x1c2e32bd…67b2`](https://sepolia.basescan.org/tx/0x1c2e32bda0222b74a2e37ec4c363cf2d0f5de960440582e2da199570c82d67b2)  | [`0xf8305a31…b46e`](https://sepolia.basescan.org/tx/0xf8305a31e287cf8f0da019725f892458d3cfd689e50a00be8a22457c58f2b46e) | [`6b810f3f…fa20`](https://stellar.expert/explorer/testnet/tx/6b810f3f37a8f2ece95786e54203b14c369e29b58831c6b8ba96c11b1dc3fa20) |
| C `CBQKPQ7K…IKZL` | [`0xcf770c30…a1fd6`](https://sepolia.basescan.org/tx/0xcf770c30de5539e4af7bf3c4f59e301d2c6df5a48724112b40d760ece00a1fd6) | [`0x1f13996e…9ed3`](https://sepolia.basescan.org/tx/0x1f13996e621b83aef4ed57c9f2e592fb66962723b8c655eda4869a3591b19ed3) | [`c8a3135d…52e2`](https://stellar.expert/explorer/testnet/tx/c8a3135dc91bfa3d996e6b7d571e4166c51288390e375dca7ab9ca5f2f9b52e2) |

## Testnet deployments

Deployed on Dec 18, 2026 for [issue #8](https://github.com/ray-protocol/ray/issues/8), from commit `2eca763`. Each address was read back from its chain after the deploy.

| Contract     | Chain            | Address                                                                                                                                                                 | Transaction                                                                                                                    |
| ------------ | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `RayRouter`  | Stellar testnet  | [`CD4MVQGHHMAZZU5LVBJCVXGZDM34K4XDGSV6MSZ2YXQ3KDA5R5ZIPTTA`](https://stellar.expert/explorer/testnet/contract/CD4MVQGHHMAZZU5LVBJCVXGZDM34K4XDGSV6MSZ2YXQ3KDA5R5ZIPTTA) | [`359b8fa2…1aef`](https://stellar.expert/explorer/testnet/tx/359b8fa241e7ae1248dc1ace5fb7331cbe605b1c11820ed7e5b91e99ad1f1aef) |
| `RayFactory` | Base Sepolia     | [`0x79aD1053391E3aDff27206E4dF113AdBfbf166D3`](https://sepolia.basescan.org/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3)                                         | [`0x0fef411d…7f99`](https://sepolia.basescan.org/tx/0x0fef411d1dea6b4b2290d1a558cfa8a927bff357b1ba4cd0815fcf9c6ad77f99)        |
| `RayAccount` | Base Sepolia     | [`0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a`](https://sepolia.basescan.org/address/0x987C3C47f5DDd3D9cf677f2A9210A5E7bC4b157a)                                         | Same as `RayFactory`, which deploys it                                                                                         |
| `RayFactory` | Arbitrum Sepolia | [`0x79aD1053391E3aDff27206E4dF113AdBfbf166D3`](https://sepolia.arbiscan.io/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3)                                          | [`0xf34f6192…fc86`](https://sepolia.arbiscan.io/tx/0xf34f6192f2530411de4b91583e42a8329e115b5ff41cae7c60c5d93b32adfc86)         |
| `RayFactory` | Arc testnet      | [`0x79aD1053391E3aDff27206E4dF113AdBfbf166D3`](https://testnet.arcscan.app/address/0x79aD1053391E3aDff27206E4dF113AdBfbf166D3)                                          | [`0x0151c985…d11e`](https://testnet.arcscan.app/tx/0x0151c9850ce2041a91f133e3275787a01190ad4b5a492ccaa931f5aeb178d11e)         |

- `RayRouter` was deployed by `GBHIIKBWTOTNFFBMZLRY7MT7OOXQWUAEZSXK5QX7TUVZKECXHSVVDSGF` with salt 0 ([ADR 0008](../adr/0008-rayrouter-id-is-fixed-before-rayfactory-is-built.md)):
  ```sh
  cd contracts/stellar
  stellar contract build --meta source_repo=github:ray-protocol/ray
  stellar contract deploy --wasm target/wasm32v1-none/release/ray_router.wasm \
    --salt 0000000000000000000000000000000000000000000000000000000000000000 \
    --source-account ray-router-deployer --network testnet
  ```
- Its Wasm hash is `6c3d7f97b07ad58b35fd0a6447bd271381126fb1b51dfab168d89e15a02f1d30` (5,184 bytes, stellar-cli 30.1.0, soroban-sdk 30.1.0), uploaded in [`942b5463…5491`](https://stellar.expert/explorer/testnet/tx/942b5463b0fe18fe9b15c8d9903ce6304df7122ea6c0cdc8fbdc50496c545491). The only exported function is `withdraw`.
- Before the real deploy, the same Wasm was deployed with salt 1 at `CDGAQHLD3D24GZHWYE66L63KW5Q7USLCS7RS6DFFDO3ACZVIB3EMCXAN` and `withdraw` was simulated against Circle's real MessageTransmitter. The simulated message had sender = that contract, recipient = `RayFactory` and the spike body from `test-vectors.json`. That instance is unused.
- `RayFactory` was deployed through `0x4e59b448…4956C` with salt 0 ([ADR 0005](../adr/0005-rayfactory-address-is-pinned-by-its-bytecode.md)):
  ```sh
  cd contracts/evm
  forge script script/DeployRayFactory.s.sol --rpc-url https://sepolia.base.org --private-key "$KEY" --broadcast
  ```
  `predict(spike Owner, 0)` on chain returns `0xe807138d58d3fdD0fF9Fab6bcf0751bB291878FB`, the Receiving address in `test-vectors.json`.
- For [issue #9](https://github.com/ray-protocol/ray/issues/9), the same script deployed `RayFactory` on Arbitrum Sepolia and Arc testnet on Dec 18, 2026, from the same build, with the `--rpc-url` of each chain. On all three chains its code hash is `0x7c884d19…c397`, and `predict(spike Owner, 0)` returns `0xe807138d…78FB`.

## First Withdrawal

Run on Dec 18, 2026 with `vp run withdraw`, the Relayer's command line, which was deleted later. The saved run is in [`recorded-runs/withdraw/base-sepolia.json`](../recorded-runs/withdraw/base-sepolia.json). Every hash below was read back from Stellar testnet and Base Sepolia after the run.

- Owner `GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP`, Unified Wallet 0 (`ray_rdh2aj4khsfpktd6epzdntgfszuklo5a`), recipient the Owner.
- The Receiving address `0xe807138d58d3fdD0fF9Fab6bcf0751bB291878FB` was funded with 20 USDC by a plain transfer from Circle's faucet while it had no code.
- One Leg from Base Sepolia: `amount` 20,000,000, `max_fee` 3,120 (1.3 bps plus 20%).
- Iris attested the Stellar message at `finalityThresholdExecuted` 2000. Its header had sender `RayRouter` (`0xf8cac0c7…7287`) and recipient `RayFactory`.
- `receiveMessage` deployed the Receiving address (93 bytes of clone code) and burned its whole balance, using 229,227 gas. Its USDC balance is now 0, and the nonce `0xd8b94170…59e5` is used.
- Iris attested the burn at `finalityThresholdExecuted` 1000 and charged `feeExecuted` 2,600.
- `mint_and_forward` paid the Owner 199,974,000 Stellar subunits (19.9974 USDC), exactly `(20,000,000 − 2,600) × 10`.
- **The Owner paid no XLM fee.** Its balance was 99,998,906,790 stroops before and after. Ray's fee account `GDSZTNUL7OB56SKPZJEDVBZ4RTLF7OPMDS5CBNN4S4JVKD574QAIF2UO` paid 5,148 stroops for the fee-bump and 111,848 for `mint_and_forward`.

| Step                                      | Transaction                                                                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Stellar `RayRouter.withdraw` (fee-bump)   | [`fadbce8e…6f0d`](https://stellar.expert/explorer/testnet/tx/fadbce8e28f0bcacd3d5cd61642bdf08fcca4c399f6638e1fc0cb8f9715b6f0d) |
| Base Sepolia `receiveMessage`, Leg burned | [`0x33f0ed47…af96`](https://sepolia.basescan.org/tx/0x33f0ed4761f990decddae766078f4801eeede338128b4b037e065c7d2223af96)        |
| Stellar `mint_and_forward`                | [`55364633…73e5`](https://stellar.expert/explorer/testnet/tx/55364633e4cb840307d051c1dc345dc766b086ed78bd53844e237e41b2e473e5) |

## Day-1 check 4: paid on three chains

Run on Dec 18, 2026 for [issue #4](https://github.com/ray-protocol/ray/issues/4), from commit `3290578`, with the Facilitator under `cf dev` and the [examples](../../examples). The saved run is in [`examples/buyer/results/payments.json`](../../examples/buyer/results/payments.json). Every hash below was read back from its chain after the run.

**Result: passed.** A stock x402 Buyer paid the example API on each chain through Ray's Facilitator, into a Receiving address with no code.

- Owner `GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP`, Unified Wallet 1 (`ray_s47yi426uczhfrz52xqtsqunrplhtqfl`), Receiving address `0x62961eDcB906CF3c112F97EBb91113A7D00583DD` from the `RayFactory` deployed for issue #8.
- The 402 offered one `exact` option per chain, $0.01 each (10,000 USDC subunits), all paying that address.
- Buyer `0x721b6Cc64636C97ca54abD0E887669Db1F9781D3` signed EIP-3009 with `@x402/fetch` and `@x402/evm`. Facilitator `0x259B11940A27C28336603604AaA45F158d8cB7C5` sent each `transferWithAuthorization` and paid its gas.
- Each receipt has status success and one USDC `Transfer` of 10,000 to the Receiving address. Its balance went from 0 to 10,000 on each chain, and it still has no code.
- On Arc the transaction set `maxFeePerGas` 54 gwei, above the 20 gwei floor, and paid 25 gwei. Arc's receipt also logs the same 0.01 USDC as a native-balance transfer from `0xffff…fffe`, because USDC is Arc's gas token.

| Chain            | Block       | Gas     | `transferWithAuthorization`                                                                                             |
| ---------------- | ----------- | ------- | ----------------------------------------------------------------------------------------------------------------------- |
| Base Sepolia     | 73,548,557  | 102,840 | [`0xce9ad634…174d`](https://sepolia.basescan.org/tx/0xce9ad634829d022b370b7bf7dfbfcf810bb33aefba9b4d0126e6e2144057174d) |
| Arbitrum Sepolia | 338,847,952 | 102,840 | [`0x517aa87c…6beb`](https://sepolia.arbiscan.io/tx/0x517aa87ccdb0a7d23f3ee1672dcbf21933c2ff41b1b17d1620d6e9acab1b6beb)  |
| Arc testnet      | 78,047,384  | 116,641 | [`0xa3b75ddc…15a1f`](https://testnet.arcscan.app/tx/0xa3b75ddc4def6b751a6504772295c878540cddc9f59860ea328b3770b1715a1f) |

## Withdrawals from all three chains

Run on Dec 18, 2026 for [issue #9](https://github.com/ray-protocol/ray/issues/9) with `vp run withdraw`, the Relayer's command line, which was deleted later. The saved runs are in [`three-chains.json`](../recorded-runs/withdraw/three-chains.json) and [`partly-done.json`](../recorded-runs/withdraw/partly-done.json). Every hash below was read back from its chain after the runs.

- Owner `GAR6BU7E…A3PP`, Unified Wallet 0, recipient the Owner. The Receiving address `0xe807138d…78FB` was funded with 5 USDC on each chain by a plain transfer from the day-1 check 4 Buyer.
- Iris attested the three messages of each `withdraw` together, one per destination domain, at `finalityThresholdExecuted` 2000.
- Fast Transfer fees charged: 1.3 bps on Base Sepolia and Arbitrum Sepolia (390 subunits on 3 USDC, 260 on 2 USDC), and 0 on Arc testnet.
- **The Owner paid no XLM fee.** Its balance was 99,998,906,790 stroops before and after both runs.

**Run 1: Done.** Three Legs of 3 USDC each. The recipient's USDC went from 209,972,700 to 299,964,900 Stellar subunits: `(3,000,000 − 390) × 10` twice, plus `3,000,000 × 10` from Arc.

| Step                                             | Transaction                                                                                                                    |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Stellar `RayRouter.withdraw` (fee-bump)          | [`a6803861…52e8`](https://stellar.expert/explorer/testnet/tx/a6803861e77ad7ded3b71af50d6816467b486b3e6ace8a3f9280490afa2552e8) |
| Base Sepolia `receiveMessage`, Leg burned        | [`0xe839236c…be05`](https://sepolia.basescan.org/tx/0xe839236cc7c43ebfb26f0226334fd447df663ab5756f72c76714a82607febe05)        |
| Arbitrum Sepolia `receiveMessage`, Leg burned    | [`0xd7f793cd…643f`](https://sepolia.arbiscan.io/tx/0xd7f793cd417159a65d64fb172809c4cfdc613ba5ee0160792cf5d86cb1cc643f)         |
| Arc testnet `receiveMessage`, Leg burned         | [`0x6231deb8…8a03`](https://testnet.arcscan.app/tx/0x6231deb87fa52e7affafd8a5f34055d0500ca8ad0efe1942c22d1dd816118a03)         |
| Stellar `mint_and_forward`, Base Sepolia Leg     | [`f95e8c0d…c1bc`](https://stellar.expert/explorer/testnet/tx/f95e8c0db5880c0916d3ecf0fca2ee3e7fe909277aa248f072facf2d6ef8c1bc) |
| Stellar `mint_and_forward`, Arbitrum Sepolia Leg | [`f491b787…cc17`](https://stellar.expert/explorer/testnet/tx/f491b787a0c8005d5024b80b5317c9ad625c2de0330f9a71502219ca3c77cc17) |
| Stellar `mint_and_forward`, Arc testnet Leg      | [`b1f448d8…cb39`](https://stellar.expert/explorer/testnet/tx/b1f448d8443ee61d7ece96a8e738149818dc9377223acc733596aa0c1e0dcb39) |

**Run 2: Partly done.** Each chain then held 2 USDC. The Base Sepolia and Arbitrum Sepolia Legs took the whole 2 USDC, and the Arc testnet Leg asked for 3 USDC.

- The two 2 USDC Legs arrived: the recipient's USDC went from 299,964,900 to 339,959,700, which is `(2,000,000 − 260) × 10` twice.
- On Arc, `receiveMessage` succeeded and `RayAccount` logged `LegFailed(3000000, 2000000)`. The Receiving address still holds 2,000,000 there, and 0 on the other two chains.
- `usedNonces(0x577d71b7…bb94)` on Arc is 1. Calling `receiveMessage` again with the same message and attestation reverts with `Nonce already used`, so the failed Leg's approval can't move money later.

| Step                                             | Transaction                                                                                                                    |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| Stellar `RayRouter.withdraw` (fee-bump)          | [`a9feafc6…97af`](https://stellar.expert/explorer/testnet/tx/a9feafc63cfab62c680e78c95c624b68422cb3f6a03dff91e6ce7dac260697af) |
| Base Sepolia `receiveMessage`, Leg burned        | [`0x03ec79c6…3278`](https://sepolia.basescan.org/tx/0x03ec79c64cb5497d2ba9fa2bd6ae406ec8983fabc0e681bc6a76591769053278)        |
| Arbitrum Sepolia `receiveMessage`, Leg burned    | [`0x1aa7a994…33d8`](https://sepolia.arbiscan.io/tx/0x1aa7a9941904c173e625988144236f536b944f46473788107fc16d823e9a33d8)         |
| Arc testnet `receiveMessage`, Leg failed         | [`0xbfb1386c…af5f`](https://testnet.arcscan.app/tx/0xbfb1386cf91ba20a1c2a867d99233a2ea4122d99b73103bdbab851a35147af5f)         |
| Stellar `mint_and_forward`, Base Sepolia Leg     | [`371536e8…8ad6`](https://stellar.expert/explorer/testnet/tx/371536e8000d412da9f2c6039f50ff99296484ea555d3f26afcbd52231b18ad6) |
| Stellar `mint_and_forward`, Arbitrum Sepolia Leg | [`18c13cbf…795d`](https://stellar.expert/explorer/testnet/tx/18c13cbf81a97ee25482c47b941979e7324cee447a9f329d09238c285591795d) |

## USDC to a contract ID with no contract

Run on Dec 22, 2026 for [issue #33](https://github.com/ray-protocol/ray/issues/33) with stellar-cli 30.1.0. Every hash below was read back from Stellar testnet RPC after the run.

**Result: passed.** USDC can be paid to a contract ID before a contract is deployed there, as [ADR 0017](../adr/0017-stellar-receiving-address-is-a-rayaccount-from-raycontroller.md) assumes.

- Contract ID `CAVMEVXNA4NGHTTQYHEA4ZQSD2ZAFWMGF5MJ65JHPOBKH76H7MK37XAN`: deployer `GD4V257ABS3WF5HGUVSSX6ZLETX7BBROKJKQZSKGFFKO4LMWOM5FD5PQ`, a fresh key that was never funded, and salt 0. `stellar contract info interface` answered `Contract not found` before and after the transfer.
  ```sh
  stellar contract id wasm --salt 0000000000000000000000000000000000000000000000000000000000000000 \
    --source-account GD4V257ABS3WF5HGUVSSX6ZLETX7BBROKJKQZSKGFFKO4LMWOM5FD5PQ --network testnet
  ```
- Sender `GCKMTHJQTXYBOFF36LW7QZCFFQFSQLSWQZA4B4IE2CVDICNJYV2KTUDT`, funded by friendbot. It added a USDC trustline and swapped 10 XLM for 21.4847727 USDC on the testnet DEX with a strict-send path payment (empty path).
- `transfer(from, to, 10000000)` on the USDC SAC `CBIELTK6…DAMA` succeeded and emitted one `transfer` event from the sender to the contract ID, amount 10,000,000 (1 USDC).
- `balance` of the contract ID was 0 before the transfer and 10,000,000 after.

| Step                               | Ledger    | Transaction                                                                                                                    |
| ---------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------ |
| USDC trustline                     | 6,381,686 | [`a008712d…da68`](https://stellar.expert/explorer/testnet/tx/a008712d45da161b2068b21fc629643293039bb7f5a45a397abc5d71f438da68) |
| 10 XLM to USDC, path payment       | 6,381,687 | [`14dad4f6…ee15`](https://stellar.expert/explorer/testnet/tx/14dad4f611d4ca350b48455ccc60fcea5ef92a7986946813644dea56b801ee15) |
| USDC `transfer` to the contract ID | 6,381,690 | [`a4782a6b…17ab`](https://stellar.expert/explorer/testnet/tx/a4782a6bfcd0fd7bd6604b3ec09e8c5e256b1193018efc8b997a3cb3812b17ab) |

## A Stellar Receiving address worked out by hand

`stellar contract id wasm` refuses a C… deployer, so the Stellar Receiving address in `packages/core/tests/wallets.test.ts` was worked out from the `HashIdPreimage` with stellar-cli 30.1.0. The inputs are the spike Owner's Unified Wallet 0 (`ray_rdh2aj4khsfpktd6epzdntgfszuklo5a`), `RayController` `CDFFX6EM…TNM5` as the deployer, and the testnet passphrase. The salt is the Wallet ID's 16 bytes (the base32 body, decoded), padded with zeros to 32 bytes.

```sh
SALT=88cfa0278a3c8af54c7e23f236ccc59600000000000000000000000000000000
NETWORK=$(printf '%s' "Test SDF Network ; September 2015" | sha256sum | cut -d' ' -f1)
HASH=$(stellar xdr encode --type HashIdPreimage --output single-base64 \
  "{\"contract_id\":{\"network_id\":\"$NETWORK\",\"contract_id_preimage\":{\"address\":{\"address\":\"CDFFX6EMWSO2IS3HJIGRYRGW4GFJBLOUXQW76PRY44NXWL4DJ2TJTNM5\",\"salt\":\"$SALT\"}}}}" \
  | base64 -d | sha256sum | cut -d' ' -f1)
stellar strkey encode "{\"contract\":\"$HASH\"}"
```

The last command prints `CD4T2BQ4TBMGOWHY5D6VHRJP2VOZ5ZYYBPHZPHIS4FY55IRZRYOT23OL`.
