import { describe, expect, it } from "vite-plus/test";
import { parseQuoteRequest, parseSubmitRequest } from "../relayer.ts";
import { OWNER, OTHER_G } from "./relayer-world.ts";

describe("a quote request", () => {
  it("reads the Owner, the Unified Wallet number, the recipient and each Leg's exact amount", () => {
    const parsed = parseQuoteRequest({
      owner: OWNER,
      index: 1,
      recipient: OTHER_G,
      legs: [{ chain: "base-sepolia", amount: "25000000" }, { chain: "arc-testnet" }],
    });

    expect(parsed.isOk() && parsed.value).toEqual({
      owner: OWNER,
      index: 1,
      recipient: OTHER_G,
      legs: [
        { chain: "base-sepolia", amount: 25_000_000n },
        { chain: "arc-testnet", amount: undefined },
      ],
    });
  });

  it("reads a Stellar Leg's exact amount in 7-decimal units", () => {
    const parsed = parseQuoteRequest({
      owner: OWNER,
      index: 0,
      legs: [{ chain: "stellar-testnet", amount: "25000000" }],
    });

    expect(parsed.isOk() && parsed.value.legs).toEqual([
      { chain: "stellar-testnet", amount: 25_000_000n },
    ]);
  });

  it("sends to the Owner and takes every chain's balance when it names no recipient and no Leg", () => {
    const parsed = parseQuoteRequest({ owner: OWNER, index: 0 });

    expect(parsed.isOk() && parsed.value).toEqual({
      owner: OWNER,
      index: 0,
      recipient: OWNER,
      legs: [],
    });
  });

  it.each([
    ["a body that isn't an object", "text"],
    ["no Owner", { index: 0 }],
    ["an Owner that isn't text", { owner: 5, index: 0 }],
    ["no Unified Wallet number", { owner: OWNER }],
    ["a Unified Wallet number that isn't a whole number", { owner: OWNER, index: "0" }],
    ["a recipient that isn't text", { owner: OWNER, index: 0, recipient: 3 }],
    ["Legs that aren't a list", { owner: OWNER, index: 0, legs: "all" }],
    [
      "a Leg on a chain Ray doesn't have",
      { owner: OWNER, index: 0, legs: [{ chain: "ethereum" }] },
    ],
    [
      "an amount in decimals",
      { owner: OWNER, index: 0, legs: [{ chain: "base-sepolia", amount: "1.5" }] },
    ],
    [
      "an amount that isn't text",
      { owner: OWNER, index: 0, legs: [{ chain: "base-sepolia", amount: 15 }] },
    ],
    [
      "two Legs on one chain",
      {
        owner: OWNER,
        index: 0,
        legs: [{ chain: "base-sepolia" }, { chain: "base-sepolia", amount: "1000000" }],
      },
    ],
  ])("refuses %s", (_, body) => {
    const parsed = parseQuoteRequest(body);

    expect(parsed.isErr() && parsed.error._tag).toBe("BadRequestError");
  });
});

describe("a submit request", () => {
  it("reads the signed transaction", () => {
    const parsed = parseSubmitRequest({ transaction: "AAAA" });

    expect(parsed.isOk() && parsed.value).toBe("AAAA");
  });

  it.each([[undefined], [{}], [{ transaction: 5 }], [{ transaction: "" }]])(
    "refuses %j",
    (body) => {
      const parsed = parseSubmitRequest(body);

      expect(parsed.isErr() && parsed.error._tag).toBe("BadRequestError");
    },
  );
});
