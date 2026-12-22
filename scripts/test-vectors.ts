import { writeFileSync } from "node:fs";
import { StrKey } from "@stellar/stellar-base";
import { bytesToHex } from "viem";
import { legBody } from "@rayprotocol/core/legs";
import type { LegMessage } from "@rayprotocol/core/legs";
import { RAY_ACCOUNT, RAY_FACTORY } from "@rayprotocol/core/ray-factory";
import { STELLAR_TESTNET } from "@rayprotocol/core/chains";
import { receivingAddress, stellarReceivingAddress, walletId } from "@rayprotocol/core/wallets";

const ownerOfKey = (key: Uint8Array) => StrKey.encodeEd25519PublicKey(Buffer.from(key));
const SPIKE_OWNER = "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP";

const cases: Array<[owner: string, index: number]> = [
  [SPIKE_OWNER, 0],
  [SPIKE_OWNER, 1],
  [SPIKE_OWNER, 2],
  [ownerOfKey(new Uint8Array(32)), 0],
  [ownerOfKey(new Uint8Array(32).fill(0xff)), 0xff_ff_ff_ff],
  [ownerOfKey(Uint8Array.from({ length: 32 }, (_, i) => i)), 7],
];

const MAX_I128 = 2n ** 127n - 1n;
const muxed = (owner: string, id: bigint) =>
  StrKey.encodeMed25519PublicKey(
    Buffer.concat([
      StrKey.decodeEd25519PublicKey(owner),
      Buffer.from(id.toString(16).padStart(16, "0"), "hex"),
    ]),
  );
const contract = (bytes: Uint8Array) => StrKey.encodeContract(Buffer.from(bytes));

const legs: Array<LegMessage> = [
  { owner: SPIKE_OWNER, index: 0, amount: 1_000_000n, maxFee: 156n, recipient: SPIKE_OWNER },
  {
    owner: SPIKE_OWNER,
    index: 1,
    amount: 25_000_000n,
    maxFee: 3250n,
    recipient: contract(Uint8Array.from({ length: 32 }, (_, i) => i)),
  },
  {
    owner: SPIKE_OWNER,
    index: 2,
    amount: 1_000_001n,
    maxFee: 0n,
    recipient: muxed(SPIKE_OWNER, 7n),
  },
  {
    owner: ownerOfKey(new Uint8Array(32)),
    index: 0xff_ff_ff_ff,
    amount: MAX_I128,
    maxFee: MAX_I128 - 1n,
    recipient: muxed(SPIKE_OWNER, 2n ** 64n - 1n),
  },
  {
    owner: ownerOfKey(new Uint8Array(32).fill(0xff)),
    index: 7,
    amount: 1_000_000n,
    maxFee: 999_999n,
    recipient: ownerOfKey(new Uint8Array(32)),
  },
];

const vectors = {
  factory: RAY_FACTORY,
  accountImplementation: RAY_ACCOUNT,
  rayController: STELLAR_TESTNET.rayController,
  wallets: cases.map(([owner, index]) => {
    const id = walletId(owner, index);
    return {
      owner,
      ownerKey: bytesToHex(StrKey.decodeEd25519PublicKey(owner)),
      index,
      walletId: id,
      receivingAddress: receivingAddress(id),
      stellarReceivingAddress: stellarReceivingAddress(id),
    };
  }),
  bodies: legs.map((leg) => ({
    owner: leg.owner,
    ownerKey: bytesToHex(StrKey.decodeEd25519PublicKey(leg.owner)),
    index: leg.index,
    amount: leg.amount.toString(),
    maxFee: leg.maxFee.toString(),
    recipient: leg.recipient,
    body: legBody(leg),
  })),
};

writeFileSync(
  new URL("../test-vectors.json", import.meta.url),
  `${JSON.stringify(vectors, null, 2)}\n`,
);
