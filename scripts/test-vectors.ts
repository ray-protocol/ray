import { writeFileSync } from "node:fs";
import { StrKey } from "@stellar/stellar-base";
import { bytesToHex } from "viem";
import { RAY_ACCOUNT, RAY_FACTORY } from "../packages/x402/src/deployment.ts";
import { receivingAddress, walletId } from "../packages/x402/src/index.ts";

const ownerOfKey = (key: Uint8Array) => StrKey.encodeEd25519PublicKey(Buffer.from(key));
const SPIKE_OWNER = "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP";

const cases: [owner: string, index: number][] = [
  [SPIKE_OWNER, 0],
  [SPIKE_OWNER, 1],
  [SPIKE_OWNER, 2],
  [ownerOfKey(new Uint8Array(32)), 0],
  [ownerOfKey(new Uint8Array(32).fill(0xff)), 0xffff_ffff],
  [ownerOfKey(Uint8Array.from({ length: 32 }, (_, i) => i)), 7],
];

const vectors = {
  factory: RAY_FACTORY,
  accountImplementation: RAY_ACCOUNT,
  wallets: cases.map(([owner, index]) => {
    const id = walletId(owner, index);
    return {
      owner,
      ownerKey: bytesToHex(StrKey.decodeEd25519PublicKey(owner)),
      index,
      walletId: id,
      receivingAddress: receivingAddress(id),
    };
  }),
};

writeFileSync(new URL("../test-vectors.json", import.meta.url), `${JSON.stringify(vectors, null, 2)}\n`);
