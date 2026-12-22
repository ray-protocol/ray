import { describe, expect, it } from "vite-plus/test";
import { OWNER, START, quoteRequest, relayerWorld } from "./relayer-world.ts";

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

describe("submitting a signed quote", () => {
  it("fee-bumps it from Ray's fee account and starts the Withdrawal In progress", async () => {
    const { relayer, quotedAndSigned } = relayerWorld();

    const view = (await relayer.submit(await quotedAndSigned())).unwrap();

    expect(view).toMatchObject({
      id: "bumped-1",
      owner: OWNER,
      index: 0,
      recipient: OWNER,
      status: "In progress",
      withdraw: { hash: "bumped-1" },
      legs: [{ chain: "base-sepolia", amount: "49000000", status: "Sending" }],
    });
    expect((await relayer.status("bumped-1")).unwrap()).toEqual(view);
  });

  it("answers a second send of the same transaction with the same Withdrawal", async () => {
    const { relayer, quotedAndSigned } = relayerWorld();
    const signed = await quotedAndSigned();

    const first = (await relayer.submit(signed)).unwrap();
    const second = (await relayer.submit(signed)).unwrap();

    expect(second.id).toBe(first.id);
    expect((await relayer.history(OWNER, 0)).unwrap()).toHaveLength(1);
  });

  it("refuses a quote older than 5 minutes, and saves nothing", async () => {
    const { relayer, quotedAndSigned, advanceClock } = relayerWorld();
    const signed = await quotedAndSigned();

    advanceClock(5 * MINUTE + 1000);
    const submitted = await relayer.submit(signed);

    expect(submitted.isErr() && submitted.error._tag).toBe("QuoteLapsedError");
    expect((await relayer.history(OWNER, 0)).unwrap()).toEqual([]);
  });

  it("takes a quote up to its last second", async () => {
    const { relayer, quotedAndSigned, advanceClock } = relayerWorld();
    const signed = await quotedAndSigned();

    advanceClock(5 * MINUTE - 1000);

    expect((await relayer.submit(signed)).isOk()).toBe(true);
  });

  it("refuses a transaction that stays valid for longer than a quote does", async () => {
    const { relayer, quotedAndSigned } = relayerWorld();
    const signed = await quotedAndSigned(quoteRequest(), {
      expiresAt: (START + 60 * MINUTE) / 1000,
    });

    const submitted = await relayer.submit(signed);

    expect(submitted.isErr() && submitted.error._tag).toBe("QuoteTooLongError");
  });

  it("refuses a transaction that the Owner didn't sign", async () => {
    const { relayer } = relayerWorld();
    const unsigned = (await relayer.quote(quoteRequest())).unwrap().transaction;

    const submitted = await relayer.submit(unsigned);

    expect(submitted.isErr() && submitted.error._tag).toBe("NotAWithdrawalError");
  });

  it("refuses a Unified Wallet number above 2", async () => {
    const { relayer, quotedAndSigned } = relayerWorld();

    const submitted = await relayer.submit(await quotedAndSigned(quoteRequest(), { index: 3 }));

    expect(submitted.isErr() && submitted.error._tag).toBe("InvalidWalletError");
  });

  it("refuses a Leg for a domain that isn't a Ray chain", async () => {
    const { relayer, quotedAndSigned } = relayerWorld();

    const submitted = await relayer.submit(
      await quotedAndSigned(quoteRequest(), {
        legs: [{ domain: 2, amount: "1000000", maxFee: "1" }],
      }),
    );

    expect(submitted.isErr() && submitted.error._tag).toBe("UnknownLegDomainError");
  });

  it("refuses a transaction that RayController or RayRouter would refuse, before Ray pays for it", async () => {
    const { relayer, quotedAndSigned, script, sent } = relayerWorld();
    const signed = await quotedAndSigned();
    script.simulationFailure = true;

    const submitted = await relayer.submit(signed);

    expect(submitted.isErr() && submitted.error._tag).toBe("WithdrawalSimulationError");
    expect(sent()).toEqual([]);
  });
});

describe("the limit of 10 Withdrawals per Unified Wallet per day", () => {
  it("refuses the 11th Withdrawal at the quote and at the submit", async () => {
    const world = relayerWorld();
    const lateSigned = await world.quotedAndSigned();
    expect(await world.submitMany(10)).toEqual(Array.from({ length: 10 }, () => true));

    const quote = await world.relayer.quote(quoteRequest());
    const submitted = await world.relayer.submit(lateSigned);

    expect(quote.isErr() && quote.error._tag).toBe("DailyLimitError");
    expect(submitted.isErr() && submitted.error._tag).toBe("DailyLimitError");
    expect((await world.relayer.history(OWNER, 0)).unwrap()).toHaveLength(10);
  });

  it("counts each Unified Wallet on its own", async () => {
    const world = relayerWorld();
    await world.submitMany(10);

    const quote = await world.relayer.quote(quoteRequest({ index: 1 }));

    expect(quote.isOk()).toBe(true);
  });

  it("lets the Unified Wallet withdraw again a day after the first Withdrawal", async () => {
    const world = relayerWorld();
    await world.submitMany(10);

    world.advanceClock(DAY + MINUTE);
    const signed = await world.quotedAndSigned();

    expect((await world.relayer.submit(signed)).isOk()).toBe(true);
  });
});

const STELLAR_LEG = [{ chain: "stellar-testnet", amount: 25_000_000n }] as const;

describe("submitting a signed quote with a Stellar Leg", () => {
  it("accepts one RayController.withdraw with no EVM Leg, fee-bumps it, and starts it In progress", async () => {
    const { relayer, quotedAndSigned } = relayerWorld();

    const view = (
      await relayer.submit(await quotedAndSigned(quoteRequest({ legs: STELLAR_LEG })))
    ).unwrap();

    expect(view).toMatchObject({
      id: "bumped-1",
      status: "In progress",
      legs: [],
      stellarLeg: { chain: "stellar-testnet", amount: "25000000", status: "Sending" },
    });
  });

  it("accepts one RayController.withdraw with a Stellar Leg and an EVM Leg, and starts both Sending", async () => {
    const { relayer, quotedAndSigned } = relayerWorld();

    const view = (
      await relayer.submit(
        await quotedAndSigned(
          quoteRequest({ legs: [...STELLAR_LEG, { chain: "base-sepolia", amount: 25_000_000n }] }),
        ),
      )
    ).unwrap();

    expect(view).toMatchObject({
      status: "In progress",
      legs: [{ chain: "base-sepolia", amount: "25000000", status: "Sending" }],
      stellarLeg: { chain: "stellar-testnet", amount: "25000000", status: "Sending" },
    });
  });

  it("refuses a RayController.withdraw that moves a Stellar amount under 0", async () => {
    const { relayer, quotedAndSigned, sent } = relayerWorld();
    const signed = await quotedAndSigned(quoteRequest(), { stellarAmount: "-1" });

    const submitted = await relayer.submit(signed);

    expect(submitted.isErr() && submitted.error._tag).toBe("NotAWithdrawalError");
    expect((await relayer.history(OWNER, 0)).unwrap()).toEqual([]);
    expect(sent()).toEqual([]);
  });

  it("refuses a RayController.withdraw that moves nothing on Stellar and has no EVM Leg", async () => {
    const { relayer, quotedAndSigned } = relayerWorld();
    const signed = await quotedAndSigned(quoteRequest({ legs: STELLAR_LEG }), {
      stellarAmount: "0",
    });

    const submitted = await relayer.submit(signed);

    expect(submitted.isErr() && submitted.error._tag).toBe("NotAWithdrawalError");
  });

  it("refuses a quote older than 5 minutes", async () => {
    const { relayer, quotedAndSigned, advanceClock } = relayerWorld();
    const signed = await quotedAndSigned(quoteRequest({ legs: STELLAR_LEG }));

    advanceClock(5 * MINUTE + 1000);
    const submitted = await relayer.submit(signed);

    expect(submitted.isErr() && submitted.error._tag).toBe("QuoteLapsedError");
  });

  it("refuses a transaction that stays valid for longer than a quote does", async () => {
    const { relayer, quotedAndSigned } = relayerWorld();
    const signed = await quotedAndSigned(quoteRequest({ legs: STELLAR_LEG }), {
      expiresAt: (START + 60 * MINUTE) / 1000,
    });

    const submitted = await relayer.submit(signed);

    expect(submitted.isErr() && submitted.error._tag).toBe("QuoteTooLongError");
  });

  it("refuses a transaction that RayController would refuse, before Ray pays for it", async () => {
    const { relayer, quotedAndSigned, script, sent } = relayerWorld();
    const signed = await quotedAndSigned(quoteRequest({ legs: STELLAR_LEG }));
    script.simulationFailure = true;

    const submitted = await relayer.submit(signed);

    expect(submitted.isErr() && submitted.error._tag).toBe("WithdrawalSimulationError");
    expect(sent()).toEqual([]);
  });

  it("counts toward the limit of 10 Withdrawals per Unified Wallet per day", async () => {
    const world = relayerWorld();
    const lateSigned = await world.quotedAndSigned(quoteRequest({ legs: STELLAR_LEG }));
    await world.submitMany(10);

    const quote = await world.relayer.quote(quoteRequest({ legs: STELLAR_LEG }));
    const submitted = await world.relayer.submit(lateSigned);

    expect(quote.isErr() && quote.error._tag).toBe("DailyLimitError");
    expect(submitted.isErr() && submitted.error._tag).toBe("DailyLimitError");
  });
});
