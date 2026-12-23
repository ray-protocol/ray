import { checkQuote } from "@rayprotocol/core/relayer";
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
import { START, testWorld, valueOf } from "./world.ts";

const STELLAR_LEG = [{ chain: "stellar-testnet", amount: "25000000" }];
const BASE_LEG = [{ chain: "base-sepolia", amount: "25000000" }];
const BOTH_LEGS = [...STELLAR_LEG, ...BASE_LEG];

const entry = (key: string, val: xdr.ScVal) =>
  new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol(key), val });

describe("a quote", () => {
  it("quotes one RayController.withdraw with the exact Stellar amount and no max fee, which the app's check accepts", async () => {
    const world = testWorld();

    const quote = valueOf(await world.quote({ index: 1, legs: STELLAR_LEG }));

    expect(quote).toMatchObject({
      owner: world.owner,
      index: 1,
      recipient: world.owner,
      expiresAt: START + 5 * 60_000,
      legs: [],
      stellarLeg: { chain: "stellar-testnet", amount: "25000000", balance: "30000000" },
      warnings: [],
    });
    expect(checkQuote(quote).isOk()).toBe(true);
  });

  it("answers with Circle's fee for an EVM Leg, a 5-minute limit and the unsigned transaction to sign", async () => {
    const world = testWorld();

    const quote = valueOf(await world.quote({ index: 0, legs: BASE_LEG }));

    expect(quote).toMatchObject({
      owner: world.owner,
      index: 0,
      recipient: world.owner,
      expiresAt: START + 5 * 60_000,
      legs: [{ chain: "base-sepolia", amount: "25000000", maxFee: "3900", feeBps: 1.3 }],
      warnings: [],
    });
    expect(quote.stellarLeg).toBeUndefined();
    expect(checkQuote(quote).isOk()).toBe(true);
  });

  it("is for the Owner of the session, whatever Owner the page names", async () => {
    const world = testWorld();

    const quote = valueOf(
      await world.quote({ owner: world.otherOwner, index: 0, legs: STELLAR_LEG }),
    );

    expect(quote.owner).toBe(world.owner);
  });

  it("refuses a request that isn't a quote request", async () => {
    const answer = await testWorld().quote({ legs: STELLAR_LEG });

    expect(answer).toMatchObject({ ok: false, message: expect.stringContaining("index") });
  });

  it("refuses a call with no session", async () => {
    const answer = await testWorld().as(undefined).quote({ index: 0, legs: STELLAR_LEG });

    expect(answer).toEqual({ ok: false, message: "Your session ended. Sign in again." });
  });
});

describe("a Withdrawal of Stellar USDC", () => {
  it("fee-bumps and sends the one transaction, hands it to the Durable Object, and ends Done from RayController's event with no Circle step", async () => {
    const world = testWorld();
    const signed = await world.quoted(0, STELLAR_LEG);

    const submitted = valueOf(await world.submit({ transaction: signed }));
    const advanced = (await world.runDelivery(submitted.id)).unwrap();
    const shown = valueOf(await world.status(submitted.id));

    expect(submitted).toMatchObject({ status: "In progress", owner: world.owner });
    expect(world.scheduled()).toEqual([submitted.id]);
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
    const submitted = valueOf(await world.submit({ transaction: signed }));

    await world.runDelivery(submitted.id);
    const shown = valueOf(await world.status(submitted.id));

    expect(shown).toMatchObject({
      status: "Failed",
      stellarLeg: { status: "Failed", failure: expect.stringContaining("Nothing moved") },
    });
  });

  it("refuses a quote older than 5 minutes", async () => {
    const world = testWorld();
    const signed = await world.quoted(0, STELLAR_LEG);

    world.advanceClock(5 * 60_000 + 1000);
    const answer = await world.submit({ transaction: signed });

    expect(answer).toMatchObject({ ok: false, message: expect.stringContaining("lapsed") });
    expect(world.submitted()).toEqual([]);
    expect(world.scheduled()).toEqual([]);
  });

  it("refuses the 11th Withdrawal of a Unified Wallet in a day, at the quote and at the submit", async () => {
    const world = testWorld();
    const eleventh = await world.quoted(0, STELLAR_LEG);
    for (let n = 0; n < 10; n += 1) {
      const answer = await world.submit({ transaction: await world.quoted(0, STELLAR_LEG) });
      expect(answer.ok).toBe(true);
    }

    const refusedSubmit = await world.submit({ transaction: eleventh });
    const refusedQuote = await world.quote({ index: 0, legs: STELLAR_LEG });
    const otherWallet = await world.quote({ index: 1, legs: STELLAR_LEG });

    const limit = { ok: false, message: expect.stringContaining("last 24 hours") };
    expect(refusedSubmit).toMatchObject(limit);
    expect(refusedQuote).toMatchObject(limit);
    expect(otherWallet.ok).toBe(true);
  });

  it("refuses a transaction that the Owner didn't sign", async () => {
    const world = testWorld();
    const quote = valueOf(await world.quote({ index: 0, legs: STELLAR_LEG }));

    const answer = await world.submit({ transaction: quote.transaction });

    expect(answer).toMatchObject({ ok: false, message: expect.stringContaining("signed") });
    expect(world.submitted()).toEqual([]);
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

    const answer = await world.submit({ transaction: world.sign(unsigned) });

    expect(answer).toMatchObject({
      ok: false,
      message: expect.stringContaining("RayController.withdraw"),
    });
    expect(world.submitted()).toEqual([]);
  });

  it("refuses another Owner's signed transaction, and sends nothing", async () => {
    const world = testWorld();
    const signed = await world.quotedByOther(0, STELLAR_LEG);

    const answer = await world.submit({ transaction: signed });

    expect(answer).toMatchObject({ ok: false, message: expect.stringContaining("another Owner") });
    expect(world.submitted()).toEqual([]);
    expect(world.scheduled()).toEqual([]);
  });

  it("refuses a submit with no session, and sends nothing", async () => {
    const world = testWorld();
    const signed = await world.quoted(0, STELLAR_LEG);

    const answer = await world.as(undefined).submit({ transaction: signed });

    expect(answer).toEqual({ ok: false, message: "Your session ended. Sign in again." });
    expect(world.submitted()).toEqual([]);
  });
});

describe("a Withdrawal of EVM USDC", () => {
  it("fee-bumps the Owner's signed transaction from Ray's fee account, sends it, and hands the Withdrawal to the Durable Object", async () => {
    const world = testWorld();
    const signed = await world.quoted(0, BASE_LEG);

    const submitted = valueOf(await world.submit({ transaction: signed }));

    expect(submitted).toMatchObject({
      status: "In progress",
      owner: world.owner,
      legs: [{ chain: "base-sepolia", status: "Sending" }],
    });
    expect(world.scheduled()).toEqual([submitted.id]);
  });

  it("carries each Leg through Iris, receiveMessage and mint_and_forward to Done, and shows every hash", async () => {
    const world = testWorld();
    const submitted = valueOf(await world.submit({ transaction: await world.quoted() }));

    const advanced = (await world.runDelivery(submitted.id)).unwrap();
    const shown = valueOf(await world.status(submitted.id));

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

  it("keeps a Withdrawal In progress after a dropped delivery, and finishes it on the run the Durable Object schedules", async () => {
    const world = testWorld();
    world.script.failedDeliveries["base-sepolia"] = 1;
    const submitted = valueOf(await world.submit({ transaction: await world.quoted() }));

    const first = (await world.runDelivery(submitted.id)).unwrap();
    const midway = valueOf(await world.status(submitted.id));
    const second = (await world.runDelivery(submitted.id)).unwrap();
    const after = valueOf(await world.status(submitted.id));

    expect(first.retryAfterMs).toBe(2000);
    expect(midway).toMatchObject({ status: "In progress", legs: [{ status: "Sending" }] });
    expect(second.retryAfterMs).toBeUndefined();
    expect(after).toMatchObject({ status: "Done", legs: [{ status: "Arrived" }] });
  });

  it("stops after 20 runs with no progress, and says so", async () => {
    const world = testWorld();
    world.script.failedDeliveries["base-sepolia"] = 1000;
    const submitted = valueOf(await world.submit({ transaction: await world.quoted() }));

    const delays: Array<number | undefined> = [];
    do {
      delays.push((await world.runDelivery(submitted.id)).unwrap().retryAfterMs);
    } while (delays.at(-1) !== undefined && delays.length < 50);
    const shown = valueOf(await world.status(submitted.id));

    expect(delays).toHaveLength(21);
    expect(delays.slice(0, 8)).toEqual([2000, 2000, 4000, 8000, 16_000, 32_000, 60_000, 60_000]);
    expect(shown.status).toBe("In progress");
    expect(shown.note).toContain("Ray stopped trying");
  });

  it("reads Partly done when one Leg fails and another arrives, and says nothing moved on the failed one", async () => {
    const world = testWorld();
    world.script.balances["arc-testnet"] = 3_000_000n;
    world.script.outcomes["arc-testnet"] = { status: "failed", amount: 3_000_000n, balance: 1n };
    const submitted = valueOf(await world.submit({ transaction: await world.quoted() }));

    await world.runDelivery(submitted.id);
    const shown = valueOf(await world.status(submitted.id));

    expect(shown.status).toBe("Partly done");
    expect(shown.legs.map(({ chain, status }) => [chain, status])).toEqual([
      ["base-sepolia", "Arrived"],
      ["arc-testnet", "Failed"],
    ]);
    expect(shown.legs[1]?.failure).toContain("Nothing moved");
    expect(shown.legs[1]?.mintAndForward).toBeUndefined();
  });

  it("reads Failed when every Leg fails", async () => {
    const world = testWorld();
    world.script.outcomes["base-sepolia"] = { status: "failed", amount: 49_000_000n, balance: 1n };
    const submitted = valueOf(await world.submit({ transaction: await world.quoted() }));

    const advanced = (await world.runDelivery(submitted.id)).unwrap();
    const shown = valueOf(await world.status(submitted.id));

    expect(advanced.retryAfterMs).toBeUndefined();
    expect(shown).toMatchObject({ status: "Failed", legs: [{ status: "Failed" }] });
  });

  it("refuses a quote older than 5 minutes, and sends nothing", async () => {
    const world = testWorld();
    const signed = await world.quoted(0, BASE_LEG);

    world.advanceClock(5 * 60_000 + 1000);
    const answer = await world.submit({ transaction: signed });

    expect(answer).toMatchObject({ ok: false, message: expect.stringContaining("lapsed") });
    expect(world.submitted()).toEqual([]);
  });
});

describe("a Withdrawal of Stellar and EVM USDC", () => {
  it("quotes one RayController.withdraw with the Stellar Leg and the EVM Leg, which the app's check accepts", async () => {
    const world = testWorld();

    const quote = valueOf(await world.quote({ index: 0, legs: BOTH_LEGS }));

    expect(quote).toMatchObject({
      legs: [{ chain: "base-sepolia", amount: "25000000", maxFee: "3900" }],
      stellarLeg: { chain: "stellar-testnet", amount: "25000000" },
    });
    expect(checkQuote(quote).isOk()).toBe(true);
  });

  it("sends the one transaction, sends the Stellar Leg in it, and carries the EVM Leg to Done", async () => {
    const world = testWorld();
    const submitted = valueOf(
      await world.submit({ transaction: await world.quoted(0, BOTH_LEGS) }),
    );

    await world.runDelivery(submitted.id);
    const shown = valueOf(await world.status(submitted.id));

    expect(shown).toMatchObject({
      status: "Done",
      withdraw: { hash: submitted.id },
      legs: [{ chain: "base-sepolia", status: "Arrived", mintAndForward: { hash: "mint-hash" } }],
      stellarLeg: { chain: "stellar-testnet", amount: "25000000", status: "Arrived" },
    });
    expect(world.submitted()).toHaveLength(1);
  });

  it("reads Partly done when the Stellar Leg fails and the EVM Leg still arrives", async () => {
    const world = testWorld();
    const legs = [{ chain: "stellar-testnet", amount: "40000000" }, ...BASE_LEG];
    const submitted = valueOf(await world.submit({ transaction: await world.quoted(0, legs) }));

    await world.runDelivery(submitted.id);
    const shown = valueOf(await world.status(submitted.id));

    expect(shown).toMatchObject({
      status: "Partly done",
      legs: [{ chain: "base-sepolia", status: "Arrived" }],
      stellarLeg: { status: "Failed", failure: expect.stringContaining("Nothing moved") },
    });
  });
});

describe("a Withdrawal's status and a Unified Wallet's list", () => {
  it("answers that Ray has no Withdrawal it doesn't have", async () => {
    const answer = await testWorld().status("abc");

    expect(answer).toEqual({ ok: false, message: "Ray has no Withdrawal abc." });
  });

  it("doesn't show another Owner's Withdrawal", async () => {
    const world = testWorld();
    const submitted = valueOf(
      await world.submit({ transaction: await world.quoted(0, STELLAR_LEG) }),
    );

    const answer = await world.as(world.otherOwner).status(submitted.id);

    expect(answer).toEqual({ ok: false, message: `Ray has no Withdrawal ${submitted.id}.` });
  });

  it("lists the session Owner's Withdrawals of a Unified Wallet, newest first, and none of another Owner", async () => {
    const world = testWorld();
    const first = valueOf(await world.submit({ transaction: await world.quoted(0, STELLAR_LEG) }));
    world.advanceClock(1000);
    const second = valueOf(await world.submit({ transaction: await world.quoted(0, STELLAR_LEG) }));

    const listed = valueOf(await world.history(0));
    const others = valueOf(await world.as(world.otherOwner).history(0));

    expect(listed.map(({ id }) => id)).toEqual([second.id, first.id]);
    expect(others).toEqual([]);
  });

  it("refuses a Unified Wallet number above 2", async () => {
    const answer = await testWorld().history(3);

    expect(answer).toMatchObject({ ok: false, message: expect.stringContaining("3 isn't") });
  });

  it("refuses a status and a list with no session", async () => {
    const world = testWorld();
    const ended = { ok: false, message: "Your session ended. Sign in again." };

    expect(await world.as(undefined).status("abc")).toEqual(ended);
    expect(await world.as(undefined).history(0)).toEqual(ended);
  });
});
