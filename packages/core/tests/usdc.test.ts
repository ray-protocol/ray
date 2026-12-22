import { describe, expect, it } from "vite-plus/test";
import type { RayChainName } from "../chains.ts";
import { parseUsdc, usdcDecimal, usdcDecimalsOn, usdcOn, usdcTrimmed } from "../usdc.ts";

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
    expect(parseUsdc(text, 6)).toBe(units);
  });

  it.each(["", "  ", "-1", "1.0000001", "1,5", "1e6", ".5", "5.", "abc", "1 000", "0x10"])(
    "refuses %j, because it isn't an exact amount of USDC",
    (text) => {
      expect(parseUsdc(text, 6)).toBeUndefined();
    },
  );

  it("is the inverse of usdcDecimal", () => {
    expect(parseUsdc(usdcDecimal(usdcOn("base-sepolia", "49123456")), 6)).toBe(49_123_456n);
  });

  it.each([
    ["25", 250_000_000n],
    ["1.0000001", 10_000_001n],
  ])("reads %s as %s Stellar USDC units, with 7 decimals", (text, units) => {
    expect(parseUsdc(text, 7)).toBe(units);
  });

  it("refuses an 8th decimal on Stellar", () => {
    expect(parseUsdc("1.00000001", 7)).toBeUndefined();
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
    expect(usdcTrimmed(usdcOn("base-sepolia", units))).toBe(text);
  });

  it("trims a Stellar amount with 7 places", () => {
    expect(usdcTrimmed(usdcOn("stellar-testnet", "10000001"))).toBe("1.0000001");
  });

  it("trims Stellar's 7-decimal units", () => {
    expect(usdcTrimmed(usdcOn("stellar-testnet", "30000001"))).toBe("3.0000001");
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
    expect(usdcDecimal(usdcOn("stellar-testnet", "100001"))).toBe("0.0100001");
    expect(usdcDecimal(usdcOn("stellar-testnet", 10_000_000n))).toBe("1.0000000");
  });
});
