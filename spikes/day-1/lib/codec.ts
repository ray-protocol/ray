// Byte layouts the spike puts on the wire. Throwaway: the real encoders live in RayRouter and the SDK.
import { StrKey } from "@stellar/stellar-sdk";

export type Hex = `0x${string}`;

export const hex = (b: Uint8Array): Hex => `0x${Buffer.from(b).toString("hex")}`;
const u256 = (v: bigint) => Buffer.from(v.toString(16).padStart(64, "0"), "hex");

export function isStellarRecipient(s: string): boolean {
  return (
    StrKey.isValidEd25519PublicKey(s) || StrKey.isValidContract(s) || StrKey.isValidMed25519PublicKey(s)
  );
}

/** Hook data that tells Stellar's CctpForwarder where to send the minted USDC. */
export function forwarderHookData(recipient: string): Hex {
  if (!isStellarRecipient(recipient)) throw new Error(`Invalid forward recipient: ${recipient}`);
  const r = Buffer.from(recipient, "utf8");
  const out = Buffer.alloc(32 + r.length); // bytes 0-23 stay zero
  out.writeUInt32BE(0, 24); // hook version
  out.writeUInt32BE(r.length, 28);
  r.copy(out, 32);
  return hex(out);
}

/** A C… contract ID as the raw 32 bytes CCTP uses for mintRecipient / destinationCaller. */
export function contractBytes32(c: string): Hex {
  if (!StrKey.isValidContract(c)) throw new Error(`Invalid contract strkey: ${c}`);
  return hex(StrKey.decodeContract(c));
}

/** An EVM address left-padded to 32 bytes. */
export function evmBytes32(addr: string): Buffer {
  const a = addr.toLowerCase().replace(/^0x/, "");
  if (!/^[0-9a-f]{40}$/.test(a)) throw new Error(`Invalid EVM address: ${addr}`);
  return Buffer.from(a.padStart(64, "0"), "hex");
}

/** The Withdrawal body from the spec: version ‖ owner ‖ index ‖ amount ‖ maxFee ‖ recipient. */
export function withdrawalBody(p: { owner: string; index: number; amount: bigint; maxFee: bigint; recipient: string }) {
  const idx = Buffer.alloc(4);
  idx.writeUInt32BE(p.index);
  return Buffer.concat([
    Buffer.from([1]),
    Buffer.from(StrKey.decodeEd25519PublicKey(p.owner)),
    idx,
    u256(p.amount),
    u256(p.maxFee),
    Buffer.from(p.recipient, "utf8"),
  ]);
}

/** Splits a CCTP V2 message into its header fields (offsets from MessageV2.sol). */
export function parseMessage(message: string) {
  const b = Buffer.from(message.replace(/^0x/, ""), "hex");
  if (b.length < 148) throw new Error(`Message too short: ${b.length} bytes`);
  return {
    version: b.readUInt32BE(0),
    sourceDomain: b.readUInt32BE(4),
    destinationDomain: b.readUInt32BE(8),
    nonce: hex(b.subarray(12, 44)),
    sender: hex(b.subarray(44, 76)),
    recipient: hex(b.subarray(76, 108)),
    destinationCaller: hex(b.subarray(108, 140)),
    minFinalityThreshold: b.readUInt32BE(140),
    finalityThresholdExecuted: b.readUInt32BE(144),
    body: hex(b.subarray(148)),
  };
}
