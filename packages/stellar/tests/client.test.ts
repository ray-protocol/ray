import { STELLAR_TESTNET } from "@rayprotocol/core/chains";
import { Keypair } from "@stellar/stellar-sdk";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createStellarClient } from "../client.ts";
import recorded from "./fixtures/stellar-leg-transactions.json" with { type: "json" };

const OWNER = "GCKMTHJQTXYBOFF36LW7QZCFFQFSQLSWQZA4B4IE2CVDICNJYV2KTUDT";
const SENT = "9fe1325541fdaed13c5bc1a4e2710d6b3975d60d2dc4dc88503fca4bce0c851d";
const ABOVE_BALANCE = "9e426141696728e16312cc45d14865d67f6deb14e8dd398f4f7a946ad6252fe9";

const answerFor = (hash: string) =>
  hash === SENT
    ? recorded.answers.sent
    : hash === ABOVE_BALANCE
      ? recorded.answers.aboveBalance
      : undefined;

const requestedHash = (sent: unknown): string => {
  const body: unknown = JSON.parse(typeof sent === "string" ? sent : "{}");
  const params =
    typeof body === "object" && body !== null && "params" in body ? body.params : undefined;
  return typeof params === "object" && params !== null && "hash" in params
    ? String(params.hash)
    : "";
};

const recordedRpc = () =>
  vi
    .spyOn(globalThis, "fetch")
    .mockImplementation((_input, init) =>
      Promise.resolve(Response.json(answerFor(requestedHash(init?.body)) ?? {})),
    );

const client = () =>
  createStellarClient({
    feeSourceSecret: Keypair.fromRawEd25519Seed(Buffer.alloc(32, 8)).secret(),
    rpcUrl: "https://soroban-testnet.example",
    sleep: () => Promise.resolve(),
  }).unwrap();

afterEach(() => {
  vi.restoreAllMocks();
});

describe("findTransaction", () => {
  it("gives RayController's stellar_leg_sent event of a Withdrawal whose Stellar Leg landed", async () => {
    recordedRpc();

    const found = await client().findTransaction(SENT);

    const events = found.isOk() ? found.value?.events : undefined;
    expect(found.isOk() && found.value?.ledger).toBe(6_382_008);
    expect(events?.find(({ contract }) => contract === STELLAR_TESTNET.rayController)).toEqual({
      contract: STELLAR_TESTNET.rayController,
      topics: ["stellar_leg_sent", OWNER, 0],
      data: { amount: 20_000_000n, recipient: OWNER },
    });
  });

  it("gives RayController's stellar_leg_failed event of a Stellar Leg above the balance", async () => {
    recordedRpc();

    const found = await client().findTransaction(ABOVE_BALANCE);

    const events = found.isOk() ? found.value?.events : undefined;
    expect(events).toEqual([
      {
        contract: STELLAR_TESTNET.rayController,
        topics: ["stellar_leg_failed", OWNER, 0],
        data: { amount: 20_000_000n, balance: 0n, reason: ["AboveBalance"], recipient: OWNER },
      },
    ]);
  });
});
