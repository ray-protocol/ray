import { describe, expect, it } from "vite-plus/test";
import {
  legStatus,
  parseLegArgs,
  planLegs,
  withdrawalStatus,
} from "../src/withdrawals/withdrawal.ts";

const balances = (base: bigint, arbitrum: bigint, arc: bigint) => ({
  "base-sepolia": base,
  "arbitrum-sepolia": arbitrum,
  "arc-testnet": arc,
});

describe("planLegs", () => {
  it("withdraws the whole balance of every chain holding at least 1 USDC", () => {
    const plan = planLegs(balances(20_000_000n, 1_000_000n, 999_999n), []);

    expect(plan.isOk() && plan.value).toEqual([
      { chain: "base-sepolia", domain: 6, amount: 20_000_000n, balance: 20_000_000n },
      { chain: "arbitrum-sepolia", domain: 3, amount: 1_000_000n, balance: 1_000_000n },
    ]);
  });

  it("refuses a Withdrawal when no chain holds 1 USDC", () => {
    const plan = planLegs(balances(999_999n, 0n, 10_000n), []);

    expect(plan.isErr() && plan.error).toMatchObject({ _tag: "NothingToWithdrawError" });
  });

  it("takes the chains and amounts the Owner names, even above the balance", () => {
    const requests = parseLegArgs(["arc-testnet=6000000", "base-sepolia"]).unwrap();

    const plan = planLegs(balances(5_000_000n, 5_000_000n, 5_000_000n), requests);

    expect(plan.isOk() && plan.value).toEqual([
      { chain: "arc-testnet", domain: 26, amount: 6_000_000n, balance: 5_000_000n },
      { chain: "base-sepolia", domain: 6, amount: 5_000_000n, balance: 5_000_000n },
    ]);
  });

  it("refuses a named Leg under 1 USDC, which RayRouter would refuse", () => {
    const requests = parseLegArgs(["base-sepolia"]).unwrap();

    const plan = planLegs(balances(999_999n, 0n, 0n), requests);

    expect(plan.isErr() && plan.error).toMatchObject({
      _tag: "LegArgumentError",
      arg: "base-sepolia",
    });
  });
});

describe("parseLegArgs", () => {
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

const leg = (stage: "sending" | "minted" | "failed") => ({ stage });

describe("withdrawalStatus", () => {
  it.each([
    [["minted", "minted", "minted"], "Done", ["Arrived", "Arrived", "Arrived"]],
    [["minted", "failed", "minted"], "Partly done", ["Arrived", "Failed", "Arrived"]],
    [["failed", "failed"], "Failed", ["Failed", "Failed"]],
    [["minted", "sending", "failed"], "In progress", ["Arrived", "Sending", "Failed"]],
  ] as const)("reads Legs %j as %s", (stages, withdrawal, legs) => {
    expect(withdrawalStatus(stages.map(leg))).toBe(withdrawal);
    expect(stages.map((stage) => legStatus(leg(stage)))).toEqual(legs);
  });
});
