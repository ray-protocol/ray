import { expect, test } from "vite-plus/test";
import { Keypair, StrKey } from "@stellar/stellar-sdk";
import { forwarderHookData, withdrawalBody, parseMessage } from "./codec.ts";

const G = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const C = "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ";

test("hook data: 24 zero bytes, version 0, length, then the strkey", () => {
  const hex = forwarderHookData(G);
  const b = Buffer.from(hex.slice(2), "hex");
  expect(b.length).toBe(32 + 56);
  expect(b.subarray(0, 24)).toStrictEqual(Buffer.alloc(24));
  expect(b.readUInt32BE(24)).toBe(0);
  expect(b.readUInt32BE(28)).toBe(56);
  expect(b.subarray(32).toString("utf8")).toBe(G);
});

test("hook data accepts a C address", () => {
  const b = Buffer.from(forwarderHookData(C).slice(2), "hex");
  expect(b.subarray(32).toString("utf8")).toBe(C);
});

test("hook data rejects a bad checksum", () => {
  const bad = G.slice(0, -1) + (G.endsWith("A") ? "B" : "A");
  expect(() => forwarderHookData(bad)).toThrow(/Invalid forward recipient/);
});

test("Ray body: version ‖ owner ‖ index ‖ amount ‖ maxFee ‖ recipient", () => {
  const owner = Keypair.random().publicKey();
  const body = withdrawalBody({ owner, index: 2, amount: 1_000_000n, maxFee: 156n, recipient: G });
  expect(body.length).toBe(1 + 32 + 4 + 32 + 32 + 56);
  expect(body[0]).toBe(1);
  expect(body.subarray(1, 33)).toStrictEqual(Buffer.from(StrKey.decodeEd25519PublicKey(owner)));
  expect(body.readUInt32BE(33)).toBe(2);
  expect(BigInt("0x" + body.subarray(37, 69).toString("hex"))).toBe(1_000_000n);
  expect(BigInt("0x" + body.subarray(69, 101).toString("hex"))).toBe(156n);
  expect(body.subarray(101).toString("utf8")).toBe(G);
});

test("parseMessage reads the V2 header at Circle's offsets", () => {
  const h = Buffer.alloc(148);
  h.writeUInt32BE(1, 0);
  h.writeUInt32BE(27, 4);
  h.writeUInt32BE(6, 8);
  h.fill(0xaa, 12, 44);
  h.fill(0xbb, 44, 76);
  h.fill(0xcc, 76, 108);
  h.writeUInt32BE(2000, 140);
  h.writeUInt32BE(2000, 144);
  const msg = "0x" + Buffer.concat([h, Buffer.from("hi")]).toString("hex");
  const m = parseMessage(msg);
  expect(m.version).toBe(1);
  expect(m.sourceDomain).toBe(27);
  expect(m.destinationDomain).toBe(6);
  expect(m.nonce).toBe("0x" + "aa".repeat(32));
  expect(m.sender).toBe("0x" + "bb".repeat(32));
  expect(m.recipient).toBe("0x" + "cc".repeat(32));
  expect(m.destinationCaller).toBe("0x" + "00".repeat(32));
  expect(m.minFinalityThreshold).toBe(2000);
  expect(m.finalityThresholdExecuted).toBe(2000);
  expect(m.body).toBe("0x" + Buffer.from("hi").toString("hex"));
});

test("parseMessage rejects a short message", () => {
  expect(() => parseMessage("0x" + "00".repeat(147))).toThrow(/too short/);
});
