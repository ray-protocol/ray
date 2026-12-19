import { Result, TaggedError } from "better-result";
import { hexToNumber, isHex, size, slice } from "viem";
import type { Hex } from "viem";

export type CctpMessage = {
  readonly version: number;
  readonly sourceDomain: number;
  readonly destinationDomain: number;
  readonly nonce: Hex;
  readonly sender: Hex;
  readonly recipient: Hex;
  readonly destinationCaller: Hex;
  readonly minFinalityThreshold: number;
  readonly finalityThresholdExecuted: number;
  readonly body: Hex;
};

export class MalformedCctpMessageError extends TaggedError("MalformedCctpMessageError")<{
  bytes: number;
  message: string;
}> {}

const HEADER_BYTES = 148;

export function parseCctpMessage(message: string): Result<CctpMessage, MalformedCctpMessageError> {
  if (!isHex(message) || size(message) < HEADER_BYTES) {
    const bytes = isHex(message) ? size(message) : 0;
    return Result.err(
      new MalformedCctpMessageError({
        bytes,
        message: `A CCTP message is hex with a ${HEADER_BYTES}-byte header, got ${bytes} bytes`,
      }),
    );
  }
  const uint32 = (at: number) => hexToNumber(slice(message, at, at + 4));
  const bytes32 = (at: number) => slice(message, at, at + 32);
  return Result.ok({
    version: uint32(0),
    sourceDomain: uint32(4),
    destinationDomain: uint32(8),
    nonce: bytes32(12),
    sender: bytes32(44),
    recipient: bytes32(76),
    destinationCaller: bytes32(108),
    minFinalityThreshold: uint32(140),
    finalityThresholdExecuted: uint32(144),
    body: size(message) === HEADER_BYTES ? "0x" : slice(message, HEADER_BYTES),
  });
}

export type AttestedMessage = {
  readonly message: Hex;
  readonly attestation: Hex;
  readonly header: CctpMessage;
};
