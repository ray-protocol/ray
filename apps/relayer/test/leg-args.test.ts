import { describe, expect, it } from "vite-plus/test";
import { parseLegArgs } from "../src/leg-args.ts";

describe("parseLegArgs", () => {
  it("reads each chain with its amount in USDC subunits, or none for the whole balance", () => {
    const parsed = parseLegArgs(["arc-testnet=6000000", "base-sepolia"]);

    expect(parsed.isOk() && parsed.value).toEqual([
      { chain: "arc-testnet", amount: 6_000_000n },
      { chain: "base-sepolia", amount: undefined },
    ]);
  });

  it.each([
    ["solana", "isn't a Ray chain"],
    ["base-sepolia=1.5", "USDC subunits"],
    ["base-sepolia=-1", "USDC subunits"],
  ])("refuses --leg %s", (arg, reason) => {
    const parsed = parseLegArgs([arg]);

    expect(parsed.isErr() && parsed.error._tag).toBe("LegArgumentError");
    expect(parsed.isErr() && parsed.error.message).toContain(reason);
  });

  it("refuses the same chain twice, since RayRouter takes one Leg per chain", () => {
    const parsed = parseLegArgs(["arc-testnet", "arc-testnet=2000000"]);

    expect(parsed.isErr() && parsed.error).toMatchObject({
      _tag: "LegArgumentError",
      arg: "arc-testnet=2000000",
    });
  });
});
