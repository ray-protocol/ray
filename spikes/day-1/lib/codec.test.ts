import { test } from "node:test";
import assert from "node:assert/strict";
import { Keypair, StrKey } from "@stellar/stellar-sdk";
import { forwarderHookData, withdrawalBody, parseMessage } from "./codec.ts";

const G = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const C = "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ";

test("hook data: 24 zero bytes, version 0, length, then the strkey", () => {
  const hex = forwarderHookData(G);
  const b = Buffer.from(hex.slice(2), "hex");
  assert.equal(b.length, 32 + 56);
  assert.deepEqual(b.subarray(0, 24), Buffer.alloc(24));
  assert.equal(b.readUInt32BE(24), 0);
  assert.equal(b.readUInt32BE(28), 56);
  assert.equal(b.subarray(32).toString("utf8"), G);
});

test("hook data accepts a C address", () => {
  const b = Buffer.from(forwarderHookData(C).slice(2), "hex");
  assert.equal(b.subarray(32).toString("utf8"), C);
});

test("hook data rejects a bad checksum", () => {
  const bad = G.slice(0, -1) + (G.endsWith("A") ? "B" : "A");
  assert.throws(() => forwarderHookData(bad), /Invalid forward recipient/);
});

test("Ray body: version ‖ owner ‖ index ‖ amount ‖ maxFee ‖ recipient", () => {
  const owner = Keypair.random().publicKey();
  const body = withdrawalBody({ owner, index: 2, amount: 1_000_000n, maxFee: 156n, recipient: G });
  assert.equal(body.length, 1 + 32 + 4 + 32 + 32 + 56);
  assert.equal(body[0], 1);
  assert.deepEqual(body.subarray(1, 33), Buffer.from(StrKey.decodeEd25519PublicKey(owner)));
  assert.equal(body.readUInt32BE(33), 2);
  assert.equal(BigInt("0x" + body.subarray(37, 69).toString("hex")), 1_000_000n);
  assert.equal(BigInt("0x" + body.subarray(69, 101).toString("hex")), 156n);
  assert.equal(body.subarray(101).toString("utf8"), G);
});

test("parseMessage reads the V2 header at Circle's offsets", () => {
  const h = Buffer.alloc(148);
  h.writeUInt32BE(1, 0);
  h.writeUInt32BE(27, 4);
  h.writeUInt32BE(6, 8);
  h.fill(0xaa, 12, 44); // nonce
  h.fill(0xbb, 44, 76); // sender
  h.fill(0xcc, 76, 108); // recipient
  h.writeUInt32BE(2000, 140);
  h.writeUInt32BE(2000, 144);
  const msg = "0x" + Buffer.concat([h, Buffer.from("hi")]).toString("hex");
  const m = parseMessage(msg);
  assert.equal(m.version, 1);
  assert.equal(m.sourceDomain, 27);
  assert.equal(m.destinationDomain, 6);
  assert.equal(m.nonce, "0x" + "aa".repeat(32));
  assert.equal(m.sender, "0x" + "bb".repeat(32));
  assert.equal(m.recipient, "0x" + "cc".repeat(32));
  assert.equal(m.destinationCaller, "0x" + "00".repeat(32));
  assert.equal(m.minFinalityThreshold, 2000);
  assert.equal(m.finalityThresholdExecuted, 2000);
  assert.equal(m.body, "0x" + Buffer.from("hi").toString("hex"));
});

test("parseMessage rejects a short message", () => {
  assert.throws(() => parseMessage("0x" + "00".repeat(147)), /too short/);
});
