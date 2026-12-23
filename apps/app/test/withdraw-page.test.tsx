import type { WithdrawalView } from "@rayprotocol/core/relayer";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";
import { WithdrawalDetails } from "../src/components/withdraw/status.tsx";
import { testWorld, valueOf } from "./world.ts";

type Outcomes = ReturnType<typeof testWorld>["script"]["outcomes"];

const BASE_LEG = { chain: "base-sepolia", amount: "25000000" };

async function ended(
  legs: ReadonlyArray<unknown>,
  outcomes: Readonly<Outcomes> = {},
): Promise<WithdrawalView> {
  const world = testWorld();
  Object.assign(world.script.outcomes, outcomes);
  const submitted = valueOf(await world.submit({ transaction: await world.quoted(0, legs) }));
  await world.runDelivery(submitted.id);
  return valueOf(await world.status(submitted.id));
}

const textOf = (html: string): string =>
  html
    .replaceAll(/<[^>]+>/g, " ")
    .replaceAll("&nbsp;", " ")
    .replaceAll(/\s+/g, " ");

describe("a Withdrawal on the Withdraw page", () => {
  it("shows a Done, a Partly done and a Failed Withdrawal, each with its Legs and their status", async () => {
    const done = await ended([BASE_LEG, { chain: "stellar-testnet", amount: "25000000" }]);
    const partly = await ended([BASE_LEG, { chain: "stellar-testnet", amount: "40000000" }]);
    const failed = await ended([BASE_LEG], {
      "base-sepolia": { status: "failed", amount: 25_000_000n, balance: 1n },
    });

    const cards = [done, partly, failed].map((withdrawal) =>
      textOf(renderToStaticMarkup(<WithdrawalDetails withdrawal={withdrawal} />)),
    );

    expect(cards.map((card) => card.trim().split(" Withdrawal on Stellar")[0])).toEqual([
      "Done",
      "Partly done",
      "Failed",
    ]);
    expect(cards[0]).toMatch(/Base Sepolia 25\.00 USDC Arrived .*Delivery on Base Sepolia/);
    expect(cards[0]).toMatch(/Mint on Stellar .*Stellar testnet 2\.50 USDC Arrived/);
    expect(cards[1]).toMatch(/Base Sepolia 25\.00 USDC Arrived/);
    expect(cards[1]).toMatch(/Stellar testnet 4\.00 USDC Failed Nothing moved/);
    expect(cards[2]).toMatch(/Base Sepolia 25\.00 USDC Failed .*Nothing moved/);
  });
});
