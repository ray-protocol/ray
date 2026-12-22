import { checkQuote } from "@rayprotocol/core/relayer";
import type { QuoteView } from "@rayprotocol/core/relayer";
import { STELLAR_TESTNET } from "@rayprotocol/core/chains";
import {
  Account,
  Address,
  Contract,
  TransactionBuilder,
  nativeToScVal,
  xdr,
} from "@stellar/stellar-sdk";
import { describe, expect, it } from "vite-plus/test";
import { START, testWorld } from "./world.ts";

describe("POST /quotes", () => {
  it("answers with the fee for each chain, a 5-minute limit and the unsigned transaction to sign", async () => {
    const world = testWorld();

    const response = await world.post("/quotes", {
      owner: world.owner,
      index: 0,
      legs: [{ chain: "base-sepolia", amount: "25000000" }],
    });

    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    expect(await response.json()).toMatchObject({
      owner: world.owner,
      index: 0,
      recipient: world.owner,
      expiresAt: START + 5 * 60_000,
      legs: [{ chain: "base-sepolia", amount: "25000000", maxFee: "3900", feeBps: 1.3 }],
      warnings: [],
    });
  });

  it("refuses a request that isn't a quote request", async () => {
    const response = await testWorld().post("/quotes", { owner: testWorld().owner });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: "BadRequestError" } });
  });

  it("answers a browser's preflight", async () => {
    const response = await testWorld().preflight("/quotes");

    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
  });
});

type View = { readonly id: string };

const entry = (key: string, val: xdr.ScVal) =>
  new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(key), val });

describe("POST /withdrawals", () => {
  it("fee-bumps the Owner's signed transaction from Ray's fee account, sends it, and hands the Withdrawal to the Durable Object", async () => {
    const world = testWorld();
    const signed = await world.quoted();

    const response = await world.post("/withdrawals", { transaction: signed });

    expect(response.status).toBe(202);
    const view = await response.json<View>();
    expect(view).toMatchObject({
      status: "In progress",
      owner: world.owner,
      legs: [{ status: "Sending" }],
    });
    expect(world.scheduled()).toEqual([view.id]);
  });

  it("carries a Withdrawal from the signature to Done, and shows every hash", async () => {
    const world = testWorld();
    const submitted = await (
      await world.post("/withdrawals", { transaction: await world.quoted() })
    ).json<View>();

    const advanced = (await world.runDelivery(submitted.id)).unwrap();
    const shown = await (await world.request(`/withdrawals/${submitted.id}`)).json();

    expect(advanced.retryAfterMs).toBeUndefined();
    expect(shown).toMatchObject({
      id: submitted.id,
      status: "Done",
      withdraw: { hash: submitted.id },
      legs: [
        {
          chain: "base-sepolia",
          status: "Arrived",
          receiveMessage: { url: expect.stringContaining("sepolia.basescan.org/tx/0x") },
          mintAndForward: { hash: "mint-hash" },
        },
      ],
    });
    expect(world.submitted()).toHaveLength(1);
  });

  it("refuses a quote older than 5 minutes", async () => {
    const world = testWorld();
    const signed = await world.quoted();

    world.advanceClock(5 * 60_000 + 1000);
    const response = await world.post("/withdrawals", { transaction: signed });

    expect(response.status).toBe(410);
    expect(await response.json()).toMatchObject({ error: { code: "QuoteLapsedError" } });
    expect(world.submitted()).toEqual([]);
  });

  it("refuses the 11th Withdrawal of a Unified Wallet in a day, at the quote and at the submit", async () => {
    const world = testWorld();
    const eleventh = await world.quoted();
    for (let n = 0; n < 10; n += 1) {
      const response = await world.post("/withdrawals", { transaction: await world.quoted() });
      expect(response.status).toBe(202);
    }

    const refusedSubmit = await world.post("/withdrawals", { transaction: eleventh });
    const refusedQuote = await world.post("/quotes", { owner: world.owner, index: 0 });
    const otherWallet = await world.post("/quotes", { owner: world.owner, index: 1 });

    expect(refusedSubmit.status).toBe(429);
    expect(refusedQuote.status).toBe(429);
    expect(await refusedQuote.json()).toMatchObject({ error: { code: "DailyLimitError" } });
    expect(otherWallet.status).toBe(200);
  });

  it("refuses a transaction that the Owner didn't sign", async () => {
    const world = testWorld();
    const body = await (
      await world.post("/quotes", { owner: world.owner, index: 0 })
    ).json<{ transaction: string }>();

    const response = await world.post("/withdrawals", { transaction: body.transaction });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: "NotAWithdrawalError" } });
  });

  it("keeps a Withdrawal In progress after a dropped delivery, and finishes it on the run the Durable Object schedules", async () => {
    const world = testWorld();
    world.script.failedDeliveries["base-sepolia"] = 1;
    const submitted = await (
      await world.post("/withdrawals", { transaction: await world.quoted() })
    ).json<View>();

    const first = (await world.runDelivery(submitted.id)).unwrap();
    const midway = await (await world.request(`/withdrawals/${submitted.id}`)).json();
    const second = (await world.runDelivery(submitted.id)).unwrap();
    const after = await (await world.request(`/withdrawals/${submitted.id}`)).json();

    expect(first.retryAfterMs).toBe(2000);
    expect(midway).toMatchObject({ status: "In progress", legs: [{ status: "Sending" }] });
    expect(second.retryAfterMs).toBeUndefined();
    expect(after).toMatchObject({ status: "Done", legs: [{ status: "Arrived" }] });
  });
});

describe("GET /withdrawals/:id and the Unified Wallet's list", () => {
  it("answers 404 for a Withdrawal it doesn't have", async () => {
    const response = await testWorld().request("/withdrawals/abc");

    expect(response.status).toBe(404);
  });

  it("lists a Unified Wallet's Withdrawals, newest first", async () => {
    const world = testWorld();
    const first = await (
      await world.post("/withdrawals", { transaction: await world.quoted() })
    ).json<View>();
    world.advanceClock(1000);
    const second = await (
      await world.post("/withdrawals", { transaction: await world.quoted() })
    ).json<View>();

    const listed = await (
      await world.request(`/owners/${world.owner}/wallets/0/withdrawals`)
    ).json<ReadonlyArray<View>>();

    expect(listed.map(({ id }) => id)).toEqual([second.id, first.id]);
  });

  it("refuses a Unified Wallet number above 2", async () => {
    const world = testWorld();

    const response = await world.request(`/owners/${world.owner}/wallets/3/withdrawals`);

    expect(response.status).toBe(400);
  });
});

const STELLAR_LEG = [{ chain: "stellar-testnet", amount: "25000000" }];

describe("a Withdrawal of Stellar USDC", () => {
  it("quotes one RayController.withdraw with the exact Stellar amount and no max fee, which the app's check accepts", async () => {
    const world = testWorld();

    const response = await world.post("/quotes", {
      owner: world.owner,
      index: 1,
      legs: STELLAR_LEG,
    });

    expect(response.status).toBe(200);
    const quote = await response.json<QuoteView>();
    expect(quote).toMatchObject({
      owner: world.owner,
      index: 1,
      legs: [],
      stellarLeg: { chain: "stellar-testnet", amount: "25000000", balance: "30000000" },
    });
    expect(checkQuote(quote).isOk()).toBe(true);
  });

  it("fee-bumps and sends the one transaction, and ends Done from RayController's event with no Circle step", async () => {
    const world = testWorld();
    const signed = await world.quoted(0, STELLAR_LEG);

    const response = await world.post("/withdrawals", { transaction: signed });
    expect(response.status).toBe(202);
    const submitted = await response.json<View>();
    const advanced = (await world.runDelivery(submitted.id)).unwrap();
    const shown = await (await world.request(`/withdrawals/${submitted.id}`)).json();

    expect(advanced.retryAfterMs).toBeUndefined();
    expect(shown).toMatchObject({
      status: "Done",
      withdraw: { hash: submitted.id },
      legs: [],
      stellarLeg: { chain: "stellar-testnet", amount: "25000000", status: "Arrived" },
    });
    expect(world.submitted()).toHaveLength(1);
  });

  it("shows a Stellar Leg above the balance as Failed, with nothing moved", async () => {
    const world = testWorld();
    const signed = await world.quoted(0, [{ chain: "stellar-testnet", amount: "40000000" }]);
    const submitted = await (
      await world.post("/withdrawals", { transaction: signed })
    ).json<View>();

    await world.runDelivery(submitted.id);
    const shown = await (await world.request(`/withdrawals/${submitted.id}`)).json();

    expect(shown).toMatchObject({
      status: "Failed",
      stellarLeg: { status: "Failed", failure: expect.stringContaining("Nothing moved") },
    });
  });

  it("refuses the Owner's signed direct RayRouter.withdraw, and sends nothing", async () => {
    const world = testWorld();
    const leg = xdr.ScVal.scvMap([
      entry("amount", nativeToScVal(1_000_000n, { type: "i128" })),
      entry("domain", nativeToScVal(6, { type: "u32" })),
      entry("max_fee", nativeToScVal(156n, { type: "i128" })),
    ]);
    const unsigned = new TransactionBuilder(new Account(world.owner, "41"), {
      fee: "100",
      networkPassphrase: "Test SDF Network ; September 2015",
    })
      .addOperation(
        new Contract(STELLAR_TESTNET.rayRouter).call(
          "withdraw",
          new Address(world.owner).toScVal(),
          nativeToScVal(0, { type: "u32" }),
          nativeToScVal(world.owner, { type: "string" }),
          xdr.ScVal.scvVec([leg]),
        ),
      )
      .setTimebounds(0, (world.now() + 60_000) / 1000)
      .build()
      .toXDR();

    const response = await world.post("/withdrawals", { transaction: world.sign(unsigned) });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: "NotAWithdrawalError" } });
    expect(world.submitted()).toEqual([]);
  });
});

const BOTH_LEGS = [...STELLAR_LEG, { chain: "base-sepolia", amount: "25000000" }];

describe("a Withdrawal of Stellar and EVM USDC", () => {
  it("quotes one RayController.withdraw with the Stellar Leg and the EVM Leg, which the app's check accepts", async () => {
    const world = testWorld();

    const response = await world.post("/quotes", { owner: world.owner, index: 0, legs: BOTH_LEGS });

    expect(response.status).toBe(200);
    const quote = await response.json<QuoteView>();
    expect(quote).toMatchObject({
      legs: [{ chain: "base-sepolia", amount: "25000000", maxFee: "3900" }],
      stellarLeg: { chain: "stellar-testnet", amount: "25000000" },
    });
    expect(checkQuote(quote).isOk()).toBe(true);
  });

  it("sends the one transaction, sends the Stellar Leg in it, and carries the EVM Leg to Done", async () => {
    const world = testWorld();
    const signed = await world.quoted(0, BOTH_LEGS);

    const submitted = await (
      await world.post("/withdrawals", { transaction: signed })
    ).json<View>();
    await world.runDelivery(submitted.id);
    const shown = await (await world.request(`/withdrawals/${submitted.id}`)).json();

    expect(shown).toMatchObject({
      status: "Done",
      withdraw: { hash: submitted.id },
      legs: [{ chain: "base-sepolia", status: "Arrived", mintAndForward: { hash: "mint-hash" } }],
      stellarLeg: { chain: "stellar-testnet", amount: "25000000", status: "Arrived" },
    });
    expect(world.submitted()).toHaveLength(1);
  });
});
