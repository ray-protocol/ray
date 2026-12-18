# The Owner approves a Withdrawal with a CCTP message sent from Stellar

The Owner signs an ordinary Stellar transaction to Ray's contract on Stellar. That contract calls Circle's `MessageTransmitterV2.send_message` once per chain in the Withdrawal. Every message goes to `RayFactory`, which has the same address on every chain. The factory accepts a message only from Circle's MessageTransmitterV2, with source domain 27 and sent by Ray's Stellar contract. It deploys the Receiving address if needed and tells it to burn. The Receiving address takes orders only from the factory. Circle's attestation is the cross-chain proof of who approved. We chose this because every Stellar wallet can sign a transaction, including a Ledger behind Varial, while only some can sign messages. It also needs no custom cryptography on EVM.

## Considered Options

- **The Owner's wallet signs a SEP-53 message, and the EVM contract checks the ed25519 signature:** this is the fallback. Base and Arbitrum have no ed25519 precompile, and the Solidity library costs about 215K gas, with its newest code unaudited. Albedo and Rabet can't sign messages.
- **A passkey Owner checked with P-256 on EVM, as in the first design:** dropped. Sellers sign in with the Stellar wallet they already have, and passkeys are out of scope for the hackathon.

## Consequences

- Circle's docs don't say whether Iris attests messages from Stellar that carry no USDC. The day-1 checks on Dec 18, 2026 showed that it does, with no fee, and that they reach `handleReceiveFinalizedMessage` on EVM ([build-facts.md](../research/build-facts.md#day-1-checks)). If Circle ever stops attesting them, the SEP-53 fallback is the way out.
- A Withdrawal takes one Stellar transaction plus one Circle attestation before any Leg can run.
- Each Leg is one CCTP message. Circle marks a message's nonce as used on delivery, so Ray keeps no nonce, run mark or deadline of its own.
- The Owner signs a whole Stellar transaction, and Ray wraps it in a fee-bump transaction to pay the fee, because LOBSTR, Albedo, Rabet and Ledger can't sign a bare authorization entry.
- A Leg that can't run, because the balance is short or under $1, is marked Failed and its message is used up. It never reverts, because a reverted message stays open and anyone could deliver it later, after new payments arrive.
- The Owner approves an exact amount and `maxFee` per Leg, never "the whole balance".
- Ray's Stellar contract checks the recipient with Soroban's own address parser before it sends any message. The EVM contracts copy the recipient into the hook data without checking it.
- Ray's Relayer moves each Withdrawal along: it submits the Owner's transaction, waits for Circle's attestations, delivers each message on its EVM chain and calls `mint_and_forward` on Stellar. Every one of these steps is open to anyone, so the Relayer can delay a Withdrawal but can't change or steal it.
