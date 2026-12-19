import { describe, expect, it } from "vite-plus/test";
import { combinePayments } from "../activity.ts";
import type { ReceivedPayment } from "../activity.ts";

const payment = (
  chain: ReceivedPayment["chain"],
  amount: string,
  paidAt: number,
  logIndex = 0,
): ReceivedPayment => ({
  chain,
  transactionHash: `0x${paidAt}`,
  logIndex,
  sender: "0x0000000000000000000000000000000000000001",
  amount,
  paidAt,
  explorer: `https://explorer.test/tx/0x${paidAt}`,
});

const WALLETS = [
  {
    index: 0,
    payments: [payment("base-sepolia", "5000000", 300), payment("arc-testnet", "2000000", 100)],
  },
  {
    index: 1,
    payments: [payment("base-sepolia", "1500000", 200), payment("arc-testnet", "500000", 400)],
  },
  { index: 2, payments: [] },
];

describe("combinePayments", () => {
  it("lists every wallet's payments newest first, each with its wallet number", () => {
    const combined = combinePayments(WALLETS, {});

    expect(combined.payments.map(({ paidAt, walletIndex }) => [paidAt, walletIndex])).toEqual([
      [400, 1],
      [300, 0],
      [200, 1],
      [100, 0],
    ]);
    expect(combined.count).toBe(4);
    expect(combined.total).toBe("9000000");
  });

  it("keeps one wallet's payments", () => {
    const combined = combinePayments(WALLETS, { wallet: 1 });

    expect(combined.payments.map(({ paidAt }) => paidAt)).toEqual([400, 200]);
    expect(combined.total).toBe("2000000");
  });

  it("keeps one chain's payments across wallets", () => {
    const combined = combinePayments(WALLETS, { chain: "arc-testnet" });

    expect(combined.payments.map(({ paidAt }) => paidAt)).toEqual([400, 100]);
    expect(combined.total).toBe("2500000");
  });

  it("applies the wallet and the chain together", () => {
    const combined = combinePayments(WALLETS, { wallet: 0, chain: "base-sepolia" });

    expect(combined.payments.map(({ paidAt }) => paidAt)).toEqual([300]);
    expect(combined.count).toBe(1);
  });

  it("says nothing was paid when no payment matches", () => {
    const combined = combinePayments(WALLETS, { wallet: 2 });

    expect(combined).toEqual({ payments: [], count: 0, total: "0" });
  });

  it("orders payments of the same second by their log index, the later log first", () => {
    const same = combinePayments(
      [
        {
          index: 0,
          payments: [payment("base-sepolia", "1", 100, 1), payment("base-sepolia", "1", 100, 2)],
        },
      ],
      {},
    );

    expect(same.payments.map(({ logIndex }) => logIndex)).toEqual([2, 1]);
  });
});
