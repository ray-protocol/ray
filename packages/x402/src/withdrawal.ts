import { StrKey } from "@stellar/stellar-base";
import { concat, numberToBytes, stringToBytes, toHex, type Hex } from "viem";

export type LegMessage = { owner: string; index: number; amount: bigint; maxFee: bigint; recipient: string };

const BODY_VERSION = 1;
const MAX_INDEX = 0xffff_ffff;
const MAX_UINT256 = 2n ** 256n - 1n;

export function withdrawalBody({ owner, index, amount, maxFee, recipient }: LegMessage): Hex {
  if (!StrKey.isValidEd25519PublicKey(owner)) {
    throw new TypeError(`The Owner must be a G… Stellar address, got "${owner}"`);
  }
  if (!isStellarRecipient(recipient)) {
    throw new TypeError(`The recipient must be a G…, C… or M… Stellar address, got "${recipient}"`);
  }
  if (!Number.isInteger(index) || index < 0 || index > MAX_INDEX) {
    throw new RangeError(`The Unified Wallet number must be an integer from 0 to ${MAX_INDEX}, got ${index}`);
  }
  for (const [name, value] of [["amount", amount], ["maxFee", maxFee]] as const) {
    if (value < 0n || value > MAX_UINT256) throw new RangeError(`${name} must fit in a uint256, got ${value}`);
  }
  return toHex(
    concat([
      numberToBytes(BODY_VERSION, { size: 1 }),
      StrKey.decodeEd25519PublicKey(owner),
      numberToBytes(index, { size: 4 }),
      numberToBytes(amount, { size: 32 }),
      numberToBytes(maxFee, { size: 32 }),
      stringToBytes(recipient),
    ]),
  );
}

function isStellarRecipient(address: string): boolean {
  return (
    StrKey.isValidEd25519PublicKey(address) || StrKey.isValidContract(address) || StrKey.isValidMed25519PublicKey(address)
  );
}
