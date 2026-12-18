import { base32nopad } from "@scure/base";
import { StrKey } from "@stellar/stellar-base";
import { concat, getContractAddress, keccak256, numberToBytes, pad, stringToBytes, type Address } from "viem";
import { RAY_ACCOUNT, RAY_FACTORY } from "./deployment.ts";

/**
 * The public ID of a Unified Wallet: `ray_` plus 32 lowercase base32 characters (RFC 4648) that
 * encode the 16-byte walletId followed by a 4-byte checksum, the first 4 bytes of keccak256(walletId).
 */
export type WalletId = `ray_${string}`;

/** Thrown when a string is not a well-formed Wallet ID. */
export class WalletIdError extends Error {
  override name = "WalletIdError";
}

const PREFIX = "ray_";
const BODY = /^[a-z2-7]{32}$/;
const WALLET_ID_TAG = stringToBytes("ray.wallet.v1");
const MAX_INDEX = 0xffff_ffff;

// ERC-1167 minimal clone init code, the code RayFactory deploys at every Receiving address.
const CLONE_INIT_CODE = concat(["0x3d602d80600a3d3981f3363d3d373d3d3d363d73", RAY_ACCOUNT, "0x5af43d82803e903d91602b57fd5bf3"]);
const CLONE_INIT_CODE_HASH = keccak256(CLONE_INIT_CODE);

/**
 * The Wallet ID of the Owner's Unified Wallet number `index`. Computed offline.
 *
 * @param owner The Owner's G… Stellar address.
 * @param index The Unified Wallet's number, an integer from 0 to 4294967295.
 * @throws {TypeError} If `owner` isn't a G… address.
 * @throws {RangeError} If `index` isn't an integer from 0 to 4294967295.
 */
export function walletId(owner: string, index: number): WalletId {
  if (!StrKey.isValidEd25519PublicKey(owner)) {
    throw new TypeError(`The Owner must be a G… Stellar address, got "${owner}"`);
  }
  if (!Number.isInteger(index) || index < 0 || index > MAX_INDEX) {
    throw new RangeError(`The Unified Wallet number must be an integer from 0 to ${MAX_INDEX}, got ${index}`);
  }
  const key = StrKey.decodeEd25519PublicKey(owner);
  const walletIdBytes = keccak256(concat([WALLET_ID_TAG, key, numberToBytes(index, { size: 4 })]), "bytes").slice(0, 16);
  return `${PREFIX}${base32nopad.encode(concat([walletIdBytes, checksum(walletIdBytes)])).toLowerCase()}`;
}

/**
 * The Receiving address that a Wallet ID fixes, the same on every Ray chain. Computed offline.
 *
 * @throws {WalletIdError} If the Wallet ID has a wrong prefix, length, character or checksum.
 */
export function receivingAddress(walletId: string): Address {
  return getContractAddress({
    opcode: "CREATE2",
    from: RAY_FACTORY,
    salt: pad(decodeWalletId(walletId), { dir: "right", size: 32 }),
    bytecodeHash: CLONE_INIT_CODE_HASH,
  });
}

function decodeWalletId(walletId: string): Uint8Array {
  if (typeof walletId !== "string" || !walletId.startsWith(PREFIX)) {
    throw new WalletIdError(`A Wallet ID starts with "${PREFIX}", got "${walletId}"`);
  }
  const body = walletId.slice(PREFIX.length);
  if (!BODY.test(body)) {
    throw new WalletIdError(
      `A Wallet ID is "${PREFIX}" plus 32 characters from a–z and 2–7, got "${walletId}"`,
    );
  }
  const bytes = base32nopad.decode(body.toUpperCase());
  const walletIdBytes = bytes.slice(0, 16);
  if (!bytesEqual(bytes.slice(16), checksum(walletIdBytes))) {
    throw new WalletIdError(`Wallet ID "${walletId}" has a bad checksum. Check it for a typo`);
  }
  return walletIdBytes;
}

function checksum(walletIdBytes: Uint8Array): Uint8Array {
  return keccak256(walletIdBytes, "bytes").slice(0, 4);
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}
