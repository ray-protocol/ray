import type { WithdrawalView } from "@rayprotocol/core/relayer";
import { describe, expect, it } from "vite-plus/test";
import { evidenceRows, isFinished, parsePayments, parsePaymentsJson } from "./evidence.ts";
import type { Evidence } from "./evidence.ts";

const paid = (hash: string, explorer: string) => ({
  payTo: "0xe807138d58d3fdD0fF9Fab6bcf0751bB291878FB",
  amount: "1000000",
  transaction: hash,
  explorer: `${explorer}/tx/${hash}`,
});

const saved = {
  "base-sepolia": paid("0xb1", "https://sepolia.basescan.org"),
  "arbitrum-sepolia": paid("0xa1", "https://sepolia.arbiscan.io"),
  "arc-testnet": paid("0xc1", "https://testnet.arcscan.app"),
};

const stellar = (hash: string) => ({
  hash,
  url: `https://stellar.expert/explorer/testnet/tx/${hash}`,
});

const withdrawal: WithdrawalView = {
  id: "w1",
  owner: "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP",
  index: 0,
  walletId: "ray_rdh2aj4khsfpktd6epzdntgfszuklo5a",
  receivingAddress: "0xe807138d58d3fdD0fF9Fab6bcf0751bB291878FB",
  stellarReceivingAddress: "CD4T2BQ4TBMGOWHY5D6VHRJP2VOZ5ZYYBPHZPHIS4FY55IRZRYOT23OL",
  recipient: "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP",
  createdAt: 0,
  status: "Partly done",
  withdraw: stellar("s1"),
  legs: [
    {
      chain: "base-sepolia",
      name: "Base Sepolia",
      domain: 6,
      amount: "1000000",
      maxFee: "130",
      status: "Arrived",
      receiveMessage: { hash: "0xb2", url: "https://sepolia.basescan.org/tx/0xb2" },
      mintAndForward: stellar("s2"),
      failure: undefined,
    },
    {
      chain: "arc-testnet",
      name: "Arc testnet",
      domain: 26,
      amount: "1000000",
      maxFee: "0",
      status: "Failed",
      receiveMessage: { hash: "0xc2", url: "https://testnet.arcscan.app/tx/0xc2" },
      mintAndForward: undefined,
      failure: "Nothing moved.",
    },
  ],
  stellarLeg: undefined,
  note: undefined,
};

describe("parsePayments", () => {
  it("reads the Buyer's payment on each Ray chain, in chain order", () => {
    const payments = parsePayments(saved);

    expect(payments.isOk() && payments.value.map(({ chain }) => chain)).toEqual([
      "base-sepolia",
      "arbitrum-sepolia",
      "arc-testnet",
    ]);
  });

  it("names the chain the Buyer didn't pay on", () => {
    const { "arc-testnet": _, ...unpaid } = saved;

    const payments = parsePayments(unpaid);

    expect(payments.isErr() && payments.error.message).toBe(
      "The Buyer saved no payment on Arc testnet",
    );
  });

  it("refuses a payment without a transaction", () => {
    const payments = parsePayments({
      ...saved,
      "base-sepolia": { ...saved["base-sepolia"], transaction: 7 },
    });

    expect(payments.isErr() && payments.error.chain).toBe("base-sepolia");
  });
});

describe("parsePaymentsJson", () => {
  it("reads the Buyer's saved file", () => {
    const payments = parsePaymentsJson(JSON.stringify(saved));

    expect(payments.isOk() && payments.value).toHaveLength(3);
  });

  it("refuses a file that isn't JSON", () => {
    const payments = parsePaymentsJson("{");

    expect(payments.isErr() && payments.error._tag).toBe("PaymentsJsonError");
  });
});

describe("evidenceRows", () => {
  it("lists every payment, the withdraw call and each Leg's hashes in the order they ran", () => {
    const payments = parsePayments(saved).unwrap();
    const evidence: Evidence = {
      ranAt: "2026-12-20T00:00:00.000Z",
      owner: withdrawal.owner,
      index: 0,
      walletId: withdrawal.walletId,
      receivingAddress: withdrawal.receivingAddress,
      price: "$1",
      payments,
      withdrawal,
    };

    expect(evidenceRows(evidence)).toEqual([
      {
        step: "x402 payment",
        chain: "Base Sepolia",
        url: "https://sepolia.basescan.org/tx/0xb1",
      },
      {
        step: "x402 payment",
        chain: "Arbitrum Sepolia",
        url: "https://sepolia.arbiscan.io/tx/0xa1",
      },
      { step: "x402 payment", chain: "Arc testnet", url: "https://testnet.arcscan.app/tx/0xc1" },
      { step: "RayController.withdraw", chain: "Stellar testnet", url: stellar("s1").url },
      {
        step: "receiveMessage and burn",
        chain: "Base Sepolia",
        url: "https://sepolia.basescan.org/tx/0xb2",
      },
      {
        step: "mint_and_forward from Base Sepolia",
        chain: "Stellar testnet",
        url: stellar("s2").url,
      },
      {
        step: "receiveMessage and burn",
        chain: "Arc testnet",
        url: "https://testnet.arcscan.app/tx/0xc2",
      },
    ]);
  });
});

describe("isFinished", () => {
  it("is false only while the Withdrawal is In progress", () => {
    expect(isFinished({ status: "In progress" })).toBe(false);
    expect(isFinished({ status: "Done" })).toBe(true);
    expect(isFinished({ status: "Partly done" })).toBe(true);
    expect(isFinished({ status: "Failed" })).toBe(true);
  });
});
