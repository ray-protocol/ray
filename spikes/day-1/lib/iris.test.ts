import { expect, test } from "vite-plus/test";
import { irisHash, maxFeeFor } from "./iris.ts";

test("a Stellar hash goes to Iris as lowercase hex with no 0x", () => {
  expect(irisHash(27, "0xABCDEF")).toBe("abcdef");
  expect(irisHash(27, "abcdef")).toBe("abcdef");
});

test("an EVM hash keeps its 0x", () => {
  expect(irisHash(6, "0xABCDEF")).toBe("0xabcdef");
  expect(irisHash(6, "abcdef")).toBe("0xabcdef");
});

test("maxFee follows Circle's example: 10 USDC at 1.3 bps is 1300, cap 1560", () => {
  expect(maxFeeFor(10_000_000n, 1.3)).toStrictEqual({ protocolFee: 1300n, maxFee: 1560n });
});

test("maxFee is zero when the tier is free", () => {
  expect(maxFeeFor(1_000_000n, 0)).toStrictEqual({ protocolFee: 0n, maxFee: 0n });
});
