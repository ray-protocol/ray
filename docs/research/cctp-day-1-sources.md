# CCTP day 1 sources

Facts checked on Dec 18, 2026 for the two day-1 flows: a generic `send_message` from Stellar testnet to Base Sepolia, and Fast Transfers from Base Sepolia to Stellar through the CctpForwarder. Each one comes from source code, Circle's docs, or a live call.

Code links are pinned to these commits:

- `circlefin/stellar-cctp` at [`45746f2`](https://github.com/circlefin/stellar-cctp/tree/45746f2c803198bc6cd586475eb3c925f12bb488). The contract code is identical to tag `release-2026-06-18T213546`. Links below use `SC/` as shorthand for `https://github.com/circlefin/stellar-cctp/blob/45746f2c803198bc6cd586475eb3c925f12bb488/`.
- `circlefin/evm-cctp-contracts` at [`a92a2b4`](https://github.com/circlefin/evm-cctp-contracts/tree/a92a2b4e7e6ef99bf0b05dca71780f5ec190e729) (master). Links below use `EV/` as shorthand for `https://github.com/circlefin/evm-cctp-contracts/blob/a92a2b4e7e6ef99bf0b05dca71780f5ec190e729/`. Base's TokenMessengerV2 runs the older commit [`7d70310`](https://github.com/circlefin/evm-cctp-contracts/blob/7d703109a2cfcb3f76375fef5f1a97f03c447b94/src/v2/TokenMessengerV2.sol), according to [CCTP fees](https://developers.circle.com/cctp/concepts/fees.md).

## 1. Stellar MessageTransmitter `send_message`

- Signature (part of the `Relayer` trait), returning nothing:
  `fn send_message(e: &Env, caller: Address, destination_domain: u32, recipient: BytesN<32>, destination_caller: BytesN<32>, min_finality_threshold: u32, message_body: Bytes)`. Source: `SC/contracts/message-transmitter-v2/src/contract.rs` L213–259.
- It has no return value, so it doesn't return the nonce. The emitted message has nonce = 32 zero bytes and `finalityThresholdExecuted` = 0 (`format_for_relay`, `SC/packages/cctp-utils/src/message/mod.rs` L57–58 and L124–148). Circle assigns the nonce off-chain and you read it from Iris ([technical guide, Nonces](https://developers.circle.com/cctp/references/technical-guide.md)).
- Auth: `caller.require_auth()` (L223). Any G or C address works. In a live simulation from G account `GDPOOPSQ…QBY3`, the only auth entry was `source_account`.
- Checks, in order:
  - `#[when_not_paused]`, error `#1000`.
  - `destination_domain != local_domain`, error `DestinationIsLocalDomain` 6900.
  - `message_body.len() <= max_message_body_size`, error `MessageBodyTooLarge` 6901.
  - `recipient` is not all zero, error `RecipientIsZero` 6902.
  - `caller` converts to 32 bytes, error `AddressTypeNotRecognized` 6903.
  - Sources: contract.rs L213–244, error codes in `SC/contracts/message-transmitter-v2/src/lib.rs` L36–65.
- It doesn't check whether the destination domain is enabled or what `min_finality_threshold` is. A live simulation passed with destination domain `999` and with `min_finality_threshold` `9999`.
- Live values from simulating the testnet contract:
  - `get_max_message_body_size` = 8192 (8193 bytes failed with `Error(Contract, #6901)`).
  - `get_version` = 1 and `get_local_domain` = 27.
  - `paused` = false.
  - `get_signature_threshold` = 2 and `get_num_enabled_attesters` = 2.
- No token, fee or USDC is involved, only the Stellar transaction fee. The live simulation's `minResourceFee` was 8039 stroops.
- Event: topics `["message_sent"]` (one Symbol). The data is an **ScMap `{ message: Bytes }`**, not a vec. The source comment says `data - [message: Bytes]` (`lib.rs` L80–84 and L125–130). The map shape is confirmed by live `getEvents` and by simulation.
- Message header `sender` = `address_to_bytes32(caller)`: the raw ed25519 key for G and the contract hash for C (contract.rs L242–244).
- Deployed version: the testnet wasm SHA-256 is `8927f7389410044b35b1d3d0d7d42ea4ed0677dea18cb1bd89be4a980566c614` (63,488 bytes). Its metadata says `rsver 1.94.0` and `rssdkver 23.5.3#d3e1ab24`, but the repo pins Rust 1.93.0 and soroban-sdk 23.5.2. So the build isn't byte-for-byte reproducible from the repo, although every behavior simulated above matches the source. The only CHANGELOG entry is `1.0.0` (2026-04-17).
- Stellar-sourced messages are attested at `finalityThresholdExecuted` 2000 even when `minFinalityThreshold` is 1000. Live Iris returned min 1000 and executed 2000 for tx `d2b882d0…28b0`. Circle lists Stellar under Standard Transfer only, with 1 block and about 5 s ([finality](https://developers.circle.com/cctp/concepts/finality-and-block-confirmations.md)). On EVM, a message from Stellar will therefore reach `handleReceiveFinalizedMessage`.

## 2. EVM MessageTransmitterV2 `receiveMessage`

- `function receiveMessage(bytes calldata message, bytes calldata attestation) external override whenNotPaused returns (bool success)`. Source: `EV/src/v2/MessageTransmitterV2.sol` L206–257.
- Branch: `if (_finalityThresholdExecuted < FINALITY_THRESHOLD_FINALIZED)` calls `handleReceiveUnfinalizedMessage`, and otherwise it calls `handleReceiveFinalizedMessage` (L224–244).
- Constants in `EV/src/v2/FinalityThresholds.sol` L21–27:
  - `FINALITY_THRESHOLD_FINALIZED = 2000`
  - `FINALITY_THRESHOLD_CONFIRMED = 1000`
  - `TOKEN_MESSENGER_MIN_FINALITY_THRESHOLD = 500`
- The handler must return `true`. The calls are wrapped in `require(…, "handleReceiveUnfinalizedMessage() failed")` and `require(…, "handleReceiveFinalizedMessage() failed")`.
- Validation (`_validateReceivedMessage`, L271–321):
  - The attestation signatures must verify.
  - The message must be at least 148 bytes.
  - `destinationDomain == localDomain`.
  - If `destinationCaller != 0`, it must equal `msg.sender`.
  - `version` must equal the contract's version.
  - The nonce must be unused.
  - `recipient` is read as `address(uint160(uint256(bytes32)))`. The upper 12 bytes are dropped without a check (`EV/src/messages/v2/AddressUtils.sol` L39–41).
- Live Base Sepolia reads: `localDomain` = 6, `version` = 1, `maxMessageBodySize` = 8192, `paused` = false.
- `IMessageHandlerV2` (`EV/src/interfaces/v2/IMessageHandlerV2.sol` L35–56):
  - `function handleReceiveFinalizedMessage(uint32 sourceDomain, bytes32 sender, uint32 finalityThresholdExecuted, bytes calldata messageBody) external returns (bool);`
  - `function handleReceiveUnfinalizedMessage(uint32 sourceDomain, bytes32 sender, uint32 finalityThresholdExecuted, bytes calldata messageBody) external returns (bool);`
- V2 header layout (`EV/src/messages/v2/MessageV2.sol` L31–41 and L52–61; identical in Stellar `SC/packages/cctp-utils/src/message/mod.rs` L45–54):

| Field                     | Offset | Bytes   | Type      |
| ------------------------- | ------ | ------- | --------- |
| version                   | 0      | 4       | uint32 BE |
| sourceDomain              | 4      | 4       | uint32 BE |
| destinationDomain         | 8      | 4       | uint32 BE |
| nonce                     | 12     | 32      | bytes32   |
| sender                    | 44     | 32      | bytes32   |
| recipient                 | 76     | 32      | bytes32   |
| destinationCaller         | 108    | 32      | bytes32   |
| minFinalityThreshold      | 140    | 4       | uint32 BE |
| finalityThresholdExecuted | 144    | 4       | uint32 BE |
| messageBody               | 148    | dynamic | bytes     |

- Docs: the recipient must implement `handleReceiveFinalizedMessage` for `finalityThresholdExecuted` ≥ 2000 and `handleReceiveUnfinalizedMessage` for < 2000. Also: "Any `minFinalityThreshold` value below **1000** is treated as **1000**, and any value above **1000** is treated as **2000**." ([technical guide](https://developers.circle.com/cctp/references/technical-guide.md)).

## 3. Iris `GET /v2/messages/27?transactionHash=…`

- Stellar tx hash format: **64 lowercase hex characters, no `0x`** (live test on tx `0b23d46b…f65f`):
  - Without `0x`: HTTP 200.
  - With a `0x` prefix: HTTP 404 `{"error":"Message not found for provided parameters"}`.
  - Uppercase hex: also 404.
  - This is the `sendResult.hash` that `@stellar/stellar-sdk` returns, which Circle's quickstart passes straight into the URL ([Stellar→Arc quickstart](https://developers.circle.com/cctp/quickstarts/transfer-usdc-stellar-arc.md), lines around `retrieveAttestation`).
- Live response for a generic (non-burn) Stellar `send_message`, 27 → 26, tx `0b23d46bfef1ac2f496c530dcefcb737df26aad8479e2ddb2e7b401bce04f65f`:
  ```json
  {
    "messages": [
      {
        "attestation": "0x78cf…1c",
        "message": "0x000000010000001b0000001a<nonce>…",
        "eventNonce": "0xef0638a2…3946",
        "cctpVersion": 2,
        "status": "complete",
        "decodedMessage": {
          "sourceDomain": "27",
          "destinationDomain": "26",
          "nonce": "0xef06…3946",
          "sender": null,
          "recipient": "0x243d7a1e9b96239cabf29fb8398ba282baca0fde",
          "destinationCaller": "0x00…00",
          "minFinalityThreshold": "2000",
          "finalityThresholdExecuted": "2000",
          "messageBody": "0x0101…",
          "decodedMessageBody": null,
          "decodedCctpXMessageBody": null
        },
        "delayReason": null
      }
    ],
    "sourceTxHash": "0b23d46b…f65f"
  }
  ```
- Field notes:
  - `eventNonce` and `nonce` are 0x-hex bytes32.
  - All numbers are strings.
  - `sender` is null when Stellar is the source.
  - `recipient` decodes as a 20-byte EVM address when the destination is EVM.
  - `decodedMessageBody` is null for a non-burn body.
  - `sourceTxHash` echoes the hash without `0x`.
  - A Stellar → Base burn (tx `d2b882d0…28b0`) has the same shape, with `decodedMessageBody` filled in (`burnToken`/`messageSender` null).
- Schema ([Get messages API](https://developers.circle.com/api-reference/cctp/all/get-messages-v2.md)):
  - `status` is `complete` or `pending_confirmations`.
  - `attestation` is nullable ("`PENDING` if the attestation is not yet available").
  - `delayReason` is null, `insufficient_fee`, `amount_above_max` or `insufficient_allowance_available`.
  - Also `forwardState`, `forwardTxHash` and `destinationMintTxHash`.
- Live Stellar testnet `getEvents` on the MessageTransmitter over the full RPC window (ledgers 6191074–6312033, Dec 11–18) found 585 `message_sent` events:
  - 557 were sent by TokenMessengerMinter (`CDNG7…THP`).
  - 28 were not burns, all from contract senders and all to domain 26.

## 4. Generic message passing in Circle's docs

- [Contract interfaces, `sendMessage`](https://developers.circle.com/cctp/references/contract-interfaces.md): "Sends a message to the recipient on the destination domain. Emits a `MessageSent` event which will be attested by Circle's attestation service."
- [Technical guide, Message passing](https://developers.circle.com/cctp/references/technical-guide.md): "To send an arbitrary message, directly call MessageTransmitterV2#sendMessage. The message recipient must implement the following methods to handle messages based on their finality threshold: …"
- The same guide says MessageTransmitterV2 is "an onchain component for generalized message passing". Contract interfaces says: "**MessageTransmitterV2**: Generic message passing."
- These pages are written for EVM and don't name a domain list. Circle's Stellar pages ([stellar.md](https://developers.circle.com/cctp/references/stellar.md), [stellar-contracts.md](https://developers.circle.com/cctp/references/stellar-contracts.md)) list `send_message` as "Core function for outgoing CCTP messages" but say nothing else about generic messages.
- Live evidence: Iris attested a generic Stellar → Arc message (`status: "complete"`, section 3).
- Fees: no doc mentions a fee for `sendMessage`. CCTP fees are defined only for burns, as "For USDC, CCTP charges fees on Fast Transfers only. Standard Transfers are free." ([fees](https://developers.circle.com/cctp/concepts/fees.md)). Neither MessageTransmitter's `send_message`/`sendMessage` takes a fee or a token (Stellar contract.rs L213–259; `EV/src/v2/MessageTransmitterV2.sol` L143–174).

## 5. Stellar CctpForwarder `mint_and_forward`

- `pub fn mint_and_forward(e: &Env, message: Bytes, attestation: Bytes)` with `#[when_not_paused]` and no return value (`SC/contracts/cctp-forwarder/src/contract.rs` L139–163).
- Auth: none. Anyone can call it. The forwarder calls `MessageTransmitter.receive_message(caller = forwarder's own address, …)` (`SC/contracts/cctp-forwarder/src/storage.rs` L164–188). That satisfies `caller.require_auth()` and the `destinationCaller` check, which compares raw 32 bytes (`SC/contracts/message-transmitter-v2/src/storage.rs` L202–212).
- Checks, in order (`SC/contracts/cctp-forwarder/src/message.rs` L123–177):
  - Message format, and message version == 1, error 7303/7304.
  - Burn message format, and burn version == 1, error 7305/7306.
  - Header `recipient` == TokenMessengerMinter, error `InvalidRecipient` 7302.
  - `mintRecipient` == the forwarder, error `InvalidMintRecipient` 7301.
  - hookData ≥ 32 bytes and hook version == 0, error `HookDataTooShort` 7300 / `InvalidHookVersion` 7313.
  - The forward recipient must not be the USDC token or the forwarder, error `InvalidForwardRecipient` 7307 (contract.rs L152–155).
  - The minted amount must be > 0, error `NoTokensMinted` 7314.
  - Error codes are in `SC/contracts/cctp-forwarder/src/lib.rs` L35–74.
  - Live: `paused` = false, `get_expected_message_version` = 1, `get_expected_burn_msg_version` = 1, and the configured MT and TMM match the testnet addresses.
- A malformed strkey makes `MuxedAddress::from_string_bytes` panic ("Any other strkey type will cause this to panic", [soroban-sdk v23.5.2 muxed_address.rs](https://github.com/stellar/rs-soroban-sdk/blob/v23.5.2/soroban-sdk/src/muxed_address.rs) L227–240). This is a host panic, not a 7307.
- Events:
  - The forwarder emits topics `["mint_and_forward"]` with data `{ forward_recipient: MuxedAddress, token: Address, amount: i128 }` (lib.rs L79–115).
  - The MessageTransmitter emits topics `["message_received", caller: Address, nonce: BytesN<32>, finality_threshold_executed: u32]` with data `{ source_domain: u32, sender: BytesN<32>, message_body: Bytes }` (MT lib.rs L86–105).
  - The SAC also emits its own transfer event.
- C recipient: the forwarder doesn't check whether the contract exists. It calls `token.transfer(forwarder, &forward_recipient, amount)` (contract.rs L159–160), and the SAC stores a C balance in contract storage ([SAC docs](https://developers.stellar.org/docs/tokens/stellar-asset-contract.md), "Using a contract `Address`"). A live simulation of a testnet USDC `transfer` to the never-deployed `CADQOBYH…P5KR` succeeded. Funds sent to a mistyped C address are lost.
- G recipient without a USDC trustline, or a G account that doesn't exist: the SAC fails with `Error(Contract, #13)` "trustline entry is missing for account" ([SAC docs](https://developers.stellar.org/docs/tokens/stellar-asset-contract.md), error table). A live simulation confirmed `#13` for both a fresh random G and an existing G with no trustline. The whole invocation reverts, including the mint and the nonce use, so you can retry after the trustline is added ([stellar.md](https://developers.circle.com/cctp/references/stellar.md): "Runs atomically. Any failure reverts the invocation.").
- Testnet forwarder wasm SHA-256: `caa4d100b5d102c07db3ff08d4c53f1f89562e8bbbf45e8bab593b1d99c1dec5` (`rsver 1.94.0`, `rssdkver 23.5.3`).

## 6. Iris fees `/v2/burn/USDC/fees/6/27`

- Live: `[{"finalityThreshold":1000,"minimumFee":1.3},{"finalityThreshold":2000,"minimumFee":0}]`. The reverse route 27/6 returns 0 for both.
- Units: `minimumFee` is basis points ("expressed in basis points (bps). For example, 1 = 0.01%"). It's a `number`, so fractions such as 1.3 are allowed ([fees API](https://developers.circle.com/api-reference/cctp/all/get-burn-usdc-fees.md)).
- Circle's maxFee formula ([fees](https://developers.circle.com/cctp/concepts/fees.md), `calculateMaxFee`):
  - `protocolFee = amount * BigInt(Math.round(minimumFee * 100)) / 1_000_000n`, then `maxFee = protocolFee * 120n / 100n`. Amounts are in 6-decimal subunits.
  - This equals `amount × bps / 10_000` plus a 20% buffer. Example: 10 USDC (10,000,000) at 1.3 bps gives protocolFee 1300 and maxFee 1560.
- `forwardFee` is an optional object `{ low, medium, high }` in USDC minor units, returned only with `?forward=true` (fees API schema). Live `6/27?forward=true` returns HTTP 400 `{"error":"Destination domain not supported for forwarding"}`.

## 7. EVM TokenMessengerV2 `depositForBurnWithHook`

- `function depositForBurnWithHook(uint256 amount, uint32 destinationDomain, bytes32 mintRecipient, address burnToken, bytes32 destinationCaller, uint256 maxFee, uint32 minFinalityThreshold, bytes calldata hookData) external notDenylistedCallers`
  - Same signature in master (`EV/src/v2/TokenMessengerV2.sol` L210–232) and in Base's `7d70310` (L201–224).
  - It reverts with `"Hook data is empty"` if `hookData.length == 0`.
- On-chain fee rules in `_depositForBurn`:
  - `require(_maxFee < _amount, "Max fee must be less than amount")`. It reverts if maxFee ≥ amount (7d70310 L309; master L344).
  - The `7d70310` code that Base runs has no other on-chain fee check.
  - Live Base Sepolia: `minFee()` and `getMinFeeAmount()` revert, which matches the version without the fee switch.
  - Master adds `if (minFee > 0) require(_maxFee >= _calcMinFeeAmount(_amount), "Insufficient max fee")`, where `_calcMinFeeAmount = max(1, amount * minFee / MIN_FEE_MULTIPLIER)` and `MIN_FEE_MULTIPLIER = 10_000_000` (master L314–319 and L347–354; `EV/src/v2/BaseTokenMessenger.sol` L114). Circle lists only Sei with this fee switch ([fees](https://developers.circle.com/cctp/concepts/fees.md)).
- A maxFee below Iris's Fast fee doesn't revert on Base. Iris downgrades the transfer: "your Fast Transfers may be degraded to Standard Transfers when the provided `maxFee` is below the required threshold" ([fees](https://developers.circle.com/cctp/concepts/fees.md)). The messages API then reports `delayReason: "insufficient_fee"`, "The max fee specified is insufficient for fast processing" ([Get messages API](https://developers.circle.com/api-reference/cctp/all/get-messages-v2.md)).
- The same fees page also says "If the actual fee exceeds your specified `maxFee`, the transaction will revert on the source blockchain". The Base source code doesn't do this. The destination enforces `feeExecuted <= maxFee` and `feeExecuted < amount` (7d70310 L425–426).

## Not found

- No Circle doc names which domains Iris attests for generic (non-burn) messages, or says whether Stellar → EVM generic messages are supported. A live Stellar → Arc (26) generic message was attested. No Stellar → Base (6) generic message existed in the 7-day RPC window to test.
- No generic message from a **G** account sender was found on testnet. Every non-burn sender in the window was a contract (each 32-byte sender returns 404 as a G account on Horizon).
- The exact deployed git commit of the Stellar contracts can't be mapped: the wasm metadata toolchain doesn't match the repo pins. The source is not verified on-chain.
- Circle's docs don't explain how Iris handles a Stellar-sourced `minFinalityThreshold` of 1000. It was attested at 2000.
