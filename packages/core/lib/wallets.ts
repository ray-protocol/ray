import { base32nopad } from "@scure/base";
import { StrKey } from "@stellar/stellar-base";
import {
  bytesToHex,
  concat,
  getContractAddress,
  keccak256,
  numberToBytes,
  pad,
  stringToBytes,
} from "viem";
import type { Address } from "viem";
import { STELLAR_TESTNET } from "./chains.ts";
import type { RayChain } from "./chains.ts";
import { contractId } from "./contract-id.ts";
import type { StellarContractId } from "./contract-id.ts";
import { RAY_ACCOUNT, RAY_FACTORY } from "./ray-factory.ts";

export type WalletId = `ray_${string}`;

export const UNIFIED_WALLETS_PER_OWNER = 3;

export class WalletIdError extends Error {
  override name = "WalletIdError";
}

const PREFIX = "ray_";
const BODY = /^[a-z2-7]{32}$/;
const WALLET_ID_TAG = stringToBytes("ray.wallet.v1");
const MAX_INDEX = 0xff_ff_ff_ff;

const EIP1167_CLONE_INIT_CODE_HASH = keccak256(
  concat([
    "0x3d602d80600a3d3981f3363d3d373d3d3d363d73",
    RAY_ACCOUNT,
    "0x5af43d82803e903d91602b57fd5bf3",
  ]),
);

export function ownerKey(owner: string): Uint8Array {
  if (!StrKey.isValidEd25519PublicKey(owner)) {
    throw new TypeError(`The Owner must be a G… Stellar address, got "${owner}"`);
  }
  return StrKey.decodeEd25519PublicKey(owner);
}

export function indexBytes(index: number): Uint8Array {
  if (!Number.isInteger(index) || index < 0 || index > MAX_INDEX) {
    throw new RangeError(
      `The Unified Wallet number must be an integer from 0 to ${MAX_INDEX}, got ${index}`,
    );
  }
  return numberToBytes(index, { size: 4 });
}

export function walletId(owner: string, index: number): WalletId {
  const key = ownerKey(owner);
  const number = indexBytes(index);
  const walletIdBytes = keccak256(concat([WALLET_ID_TAG, key, number]), "bytes").slice(0, 16);
  return `${PREFIX}${base32nopad.encode(concat([walletIdBytes, checksum(walletIdBytes)])).toLowerCase()}`;
}

export function receivingAddress(walletId: string): Address {
  return getContractAddress({
    opcode: "CREATE2",
    from: RAY_FACTORY,
    salt: pad(decodeWalletId(walletId), { dir: "right", size: 32 }),
    bytecodeHash: EIP1167_CLONE_INIT_CODE_HASH,
  });
}

export function stellarReceivingAddress(walletId: string): StellarContractId {
  const salt = bytesToHex(pad(decodeWalletId(walletId), { dir: "right", size: 32 })).slice(2);
  return contractId(
    { deployer: STELLAR_TESTNET.rayController, salt },
    STELLAR_TESTNET.networkPassphrase,
  ).unwrap();
}

export type ReceivingAddress = Address | StellarContractId;

export function receivingAddressOn(kind: RayChain["kind"], walletId: string): ReceivingAddress {
  switch (kind) {
    case "evm":
      return receivingAddress(walletId);
    case "stellar":
      return stellarReceivingAddress(walletId);
    default: {
      const unknown: never = kind;
      return unknown;
    }
  }
}

export type WalletAddresses = {
  readonly receivingAddress: Address;
  readonly stellarReceivingAddress: StellarContractId;
};

export function walletAddressOn(wallet: WalletAddresses, kind: RayChain["kind"]): ReceivingAddress {
  return kind === "evm" ? wallet.receivingAddress : wallet.stellarReceivingAddress;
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
