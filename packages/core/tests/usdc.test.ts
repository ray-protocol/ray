import { describe, expect, it } from "vite-plus/test";
import type { RayChainName } from "../chains.ts";
import { parseUsdc, usdcDecimal, usdcDecimalsOn, usdcTrimmed } from "../usdc.ts";

describe("parseUsdc", () => {
  it.each([
    ["25", 25_000_000n],
    ["25.5", 25_500_000n],
    ["0.000001", 1n],
    ["1.000000", 1_000_000n],
    ["0", 0n],
    ["007.50", 7_500_000n],
    [" 12.34 ", 12_340_000n],
  ])("reads %j as %s USDC subunits", (text, units) => {
    expect(parseUsdc(text)).toBe(units);
  });

  it.each(["", "  ", "-1", "1.0000001", "1,5", "1e6", ".5", "5.", "abc", "1 000", "0x10"])(
    "refuses %j, because it isn't an exact amount of USDC",
    (text) => {
      expect(parseUsdc(text)).toBeUndefined();
    },
  );

  it("is the inverse of usdcDecimal", () => {
    expect(parseUsdc(usdcDecimal("49123456"))).toBe(49_123_456n);
  });
});

describe("usdcTrimmed", () => {
  it.each([
    ["0", "0.00"],
    ["1000000", "1.00"],
    ["3500000", "3.50"],
    ["1", "0.000001"],
    ["49123450", "49.12345"],
    ["12000000000", "12000.00"],
  ])("writes %s subunits as %s", (units, text) => {
    expect(usdcTrimmed(units)).toBe(text);
  });
});

describe("USDC on each Ray chain", () => {
  it("has 6 decimals on the EVM chains and 7 on Stellar", () => {
    const chains: ReadonlyArray<RayChainName> = [
      "base-sepolia",
      "arbitrum-sepolia",
      "arc-testnet",
      "stellar-testnet",
    ];

    expect(chains.map((chain) => usdcDecimalsOn(chain))).toEqual([6, 6, 6, 7]);
  });

  it("is written with 7 places on Stellar", () => {
    expect(usdcDecimal("100001", 7)).toBe("0.0100001");
    expect(usdcDecimal("10000000", 7)).toBe("1.0000000");
  });
});
