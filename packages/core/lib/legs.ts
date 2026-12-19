import { StrKey } from "@stellar/stellar-base";
import { concat, maxUint256, numberToBytes, stringToBytes, toHex } from "viem";
import type { Hex } from "viem";
import { indexBytes, ownerKey } from "./wallets.ts";

export type LegMessage = {
  readonly owner: string;
  readonly index: number;
  readonly amount: bigint;
  readonly maxFee: bigint;
  readonly recipient: string;
};

const BODY_VERSION = 1;

export function legBody({ owner, index, amount, maxFee, recipient }: LegMessage): Hex {
  const key = ownerKey(owner);
  const number = indexBytes(index);
  if (!isStellarRecipient(recipient)) {
    throw new TypeError(`The recipient must be a G…, C… or M… Stellar address, got "${recipient}"`);
  }
  for (const [name, value] of [
    ["amount", amount],
    ["maxFee", maxFee],
  ] as const) {
    if (value < 0n || value > maxUint256) {
      throw new RangeError(`${name} must fit in a uint256, got ${value}`);
    }
  }
  return toHex(
    concat([
      numberToBytes(BODY_VERSION, { size: 1 }),
      key,
      number,
      numberToBytes(amount, { size: 32 }),
      numberToBytes(maxFee, { size: 32 }),
      stringToBytes(recipient),
    ]),
  );
}

function isStellarRecipient(address: string): boolean {
  return (
    StrKey.isValidEd25519PublicKey(address) ||
    StrKey.isValidContract(address) ||
    StrKey.isValidMed25519PublicKey(address)
  );
}
