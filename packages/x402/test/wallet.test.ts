import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { receivingAddress, walletId, WalletIdError } from "../src/index.ts";
import vectors from "../../../test-vectors.json" with { type: "json" };

// Worked by hand with `cast keccak`, `cast compute-address`, `cast create2` and Python's base32,
// independent of the SDK. The Owner is the day-1 spike account.
const SPIKE_OWNER = "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP";
const SPIKE_WALLET_ID = "ray_rdh2aj4khsfpktd6epzdntgfszuklo5a";
const SPIKE_RECEIVING_ADDRESS = "0xb75fCE01cDE6dCa4be39e4a4701bbE4B6d5eb93a";

describe("walletId", () => {
  it("turns an Owner and a number into a Wallet ID", () => {
    assert.equal(walletId(SPIKE_OWNER, 0), SPIKE_WALLET_ID);
  });

  it("rejects an Owner that isn't a G… address", () => {
    for (const owner of [
      "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA", // a C… contract
      "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PQ", // bad strkey checksum
      "",
    ]) {
      assert.throws(() => walletId(owner, 0), { name: "TypeError", message: /G… Stellar address/ }, owner);
    }
  });

  it("rejects a number that isn't a uint32", () => {
    for (const index of [-1, 1.5, 2 ** 32, Number.NaN]) {
      assert.throws(() => walletId(SPIKE_OWNER, index), RangeError, String(index));
    }
  });
});

describe("receivingAddress", () => {
  it("turns a Wallet ID into its Receiving address", () => {
    assert.equal(receivingAddress(SPIKE_WALLET_ID), SPIKE_RECEIVING_ADDRESS);
  });

  it("rejects a wrong prefix", () => {
    for (const id of [
      "rey_rdh2aj4khsfpktd6epzdntgfszuklo5a",
      "RAY_rdh2aj4khsfpktd6epzdntgfszuklo5a",
      "rdh2aj4khsfpktd6epzdntgfszuklo5a",
    ]) {
      assert.throws(() => receivingAddress(id), { name: "WalletIdError", message: /starts with "ray_"/ }, id);
    }
  });

  it("rejects a bad checksum", () => {
    for (const id of [
      "ray_sdh2aj4khsfpktd6epzdntgfszuklo5a", // first character changed: walletId part
      "ray_rdh2aj4khsfpktd6epzdntgfszuklo5b", // last character changed: checksum part
    ]) {
      assert.throws(() => receivingAddress(id), { name: "WalletIdError", message: /bad checksum/ }, id);
    }
  });

  it("rejects a wrong length or a character outside a–z and 2–7", () => {
    for (const id of [
      "ray_rdh2aj4khsfpktd6epzdntgfszuklo5",
      "ray_rdh2aj4khsfpktd6epzdntgfszuklo5aa",
      "ray_rdh2aj4khsfpktd6epzdntgfszuklo51",
      "ray_RDH2AJ4KHSFPKTD6EPZDNTGFSZUKLO5A",
    ]) {
      assert.throws(() => receivingAddress(id), { name: "WalletIdError", message: /32 characters from a–z and 2–7/ }, id);
    }
  });

  it("throws the exported WalletIdError class", () => {
    assert.throws(() => receivingAddress("ray_"), WalletIdError);
  });
});

describe("shared test vectors", () => {
  for (const v of vectors.wallets) {
    it(`matches ${v.owner} number ${v.index}`, () => {
      assert.equal(walletId(v.owner, v.index), v.walletId);
      assert.equal(receivingAddress(v.walletId), v.receivingAddress);
    });
  }
});
