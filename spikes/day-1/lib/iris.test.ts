import { test } from "node:test";
import assert from "node:assert/strict";
import { irisHash, maxFeeFor } from "./iris.ts";

test("a Stellar hash goes to Iris as lowercase hex with no 0x", () => {
  assert.equal(irisHash(27, "0xABCDEF"), "abcdef");
  assert.equal(irisHash(27, "abcdef"), "abcdef");
});

test("an EVM hash keeps its 0x", () => {
  assert.equal(irisHash(6, "0xABCDEF"), "0xabcdef");
  assert.equal(irisHash(6, "abcdef"), "0xabcdef");
});

test("maxFee follows Circle's example: 10 USDC at 1.3 bps is 1300, cap 1560", () => {
  assert.deepEqual(maxFeeFor(10_000_000n, 1.3), { protocolFee: 1300n, maxFee: 1560n });
});

test("maxFee is zero when the tier is free", () => {
  assert.deepEqual(maxFeeFor(1_000_000n, 0), { protocolFee: 0n, maxFee: 0n });
});
