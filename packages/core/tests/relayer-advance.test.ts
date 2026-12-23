import { describe, expect, it } from "vite-plus/test";
import { receivingAddress, walletId } from "../wallets.ts";
import { OWNER, quoteRequest, relayerWorld } from "./relayer-world.ts";
import type { StellarLegResult } from "./relayer-world.ts";

const FAILED_LEG = { status: "failed", amount: 49_000_000n, balance: 1n } as const;

const BURN = {
  message: "0x01",
  attestation: "0x02",
  header: {
    version: 1,
    sourceDomain: 6,
    destinationDomain: 27,
    nonce: `0x${"0e".repeat(32)}`,
    sender: `0x${"00".repeat(32)}`,
    recipient: `0x${"00".repeat(32)}`,
    destinationCaller: `0x${"00".repeat(32)}`,
    minFinalityThreshold: 1000,
    finalityThresholdExecuted: 1000,
    body: "0x",
  },
};

const savedWithMint = (mint: unknown) => {
  const id = walletId(OWNER, 0);
  const progress = {
    stage: "submitted",
    owner: OWNER,
    index: 0,
    walletId: id,
    receivingAddress: receivingAddress(id, "evm"),
    recipient: OWNER,
    legs: [
      {
        stage: "minted",
        chain: "base-sepolia",
        domain: 6,
        amount: "49000000",
        maxFee: "7644",
        feeBps: 1.3,
        balance: "49000000",
        message: BURN,
        delivery: { hash: `0x${"de".repeat(32)}`, relayer: `0x${"09".padStart(40, "0")}` },
        burn: BURN,
        mint,
      },
    ],
    withdrawal: {
      signedXdr: "signed",
      feeBumpXdr: "bumped",
      feeSource: "GFEE",
      hash: "bumped-1",
      ownerXlmBefore: "100",
      ledger: 7,
      ownerXlmAfter: "100",
    },
  };
  return relayerWorld({
    before: "0003",
    statements: [
      `INSERT INTO withdrawals (id, owner, wallet_index, created_at, progress, attempts) VALUES ('saved', '${OWNER}', 0, 1, '${JSON.stringify(progress)}', 1)`,
    ],
  });
};

describe("a Withdrawal saved with a minted Leg", () => {
  it("shows a row saved before the mint's USDC reads were optional as Done, with its mint_and_forward", async () => {
    const world = savedWithMint({
      hash: "old-mint",
      ledger: 8,
      recipientUsdcBefore: "0",
      recipientUsdcAfter: "49000000",
    });

    const view = (await world.relayer.status("saved")).unwrap();

    expect(view?.status).toBe("Done");
    expect(view?.legs[0]).toMatchObject({
      status: "Arrived",
      mintAndForward: {
        hash: "old-mint",
        url: "https://stellar.expert/explorer/testnet/tx/old-mint",
      },
    });
  });

  it("shows a Leg whose message was received earlier, with no known hash, as Arrived with no mint_and_forward", async () => {
    const world = savedWithMint({ receivedEarlier: true });

    const view = (await world.relayer.status("saved")).unwrap();

    expect(view?.status).toBe("Done");
    expect(view?.legs[0]?.status).toBe("Arrived");
    expect(view?.legs[0]?.mintAndForward).toBeUndefined();
  });
});

describe("carrying a Withdrawal", () => {
  it("delivers each Leg and ends Done, with the hashes on Stellar and on the EVM chain", async () => {
    const world = relayerWorld();
    const { id } = await world.submitOne();

    const advanced = (await world.relayer.advance(id)).unwrap();

    expect(advanced.retryAfterMs).toBeUndefined();
    expect(advanced.view).toMatchObject({
      status: "Done",
      withdraw: {
        hash: "bumped-1",
        url: "https://stellar.expert/explorer/testnet/tx/bumped-1",
      },
      legs: [
        {
          chain: "base-sepolia",
          status: "Arrived",
          receiveMessage: {
            hash: `0x${"de".repeat(32)}`,
            url: `https://sepolia.basescan.org/tx/0x${"de".repeat(32)}`,
          },
          mintAndForward: {
            hash: "mint-hash",
            url: "https://stellar.expert/explorer/testnet/tx/mint-hash",
          },
          failure: undefined,
        },
      ],
    });
    expect((await world.relayer.status(id)).unwrap()).toEqual(advanced.view);
    expect(world.sent().map(({ what }) => what)).toEqual([
      "submit",
      "receiveMessage",
      "mint_and_forward",
    ]);
  });

  it("reads Partly done when one Leg fails and another arrives, and says nothing moved on the failed one", async () => {
    const world = relayerWorld();
    world.script.balances["arc-testnet"] = 3_000_000n;
    world.script.outcomes["arc-testnet"] = { ...FAILED_LEG, amount: 3_000_000n };
    const { id } = await world.submitOne();

    const { view } = (await world.relayer.advance(id)).unwrap();

    expect(view.status).toBe("Partly done");
    expect(view.legs.map(({ chain, status }) => [chain, status])).toEqual([
      ["base-sepolia", "Arrived"],
      ["arc-testnet", "Failed"],
    ]);
    expect(view.legs[1]?.failure).toBe(
      "Nothing moved. The Receiving address held 0.000001 USDC and the Leg asked for 3.00 USDC, so the money stays in your Unified Wallet.",
    );
    expect(view.legs[1]?.mintAndForward).toBeUndefined();
  });

  it("reads Failed when every Leg fails", async () => {
    const world = relayerWorld();
    world.script.outcomes["base-sepolia"] = FAILED_LEG;
    const { id } = await world.submitOne();

    const { view, retryAfterMs } = (await world.relayer.advance(id)).unwrap();

    expect(view.status).toBe("Failed");
    expect(retryAfterMs).toBeUndefined();
    expect(world.sent().map(({ what }) => what)).toEqual(["submit", "receiveMessage"]);
  });

  it("does nothing more for a Withdrawal that has ended", async () => {
    const world = relayerWorld();
    const { id } = await world.submitOne();
    await world.relayer.advance(id);
    const sentBefore = world.sent().length;

    const again = (await world.relayer.advance(id)).unwrap();

    expect(again.view.status).toBe("Done");
    expect(again.retryAfterMs).toBeUndefined();
    expect(world.sent()).toHaveLength(sentBefore);
  });

  it("knows no Withdrawal it didn't save", async () => {
    const advanced = await relayerWorld().relayer.advance("bumped-404");

    expect(advanced.isErr() && advanced.error._tag).toBe("WithdrawalNotFoundError");
  });
});

describe("a delivery that was dropped", () => {
  it("stays In progress, asks to be run again, and finishes Done on the next run", async () => {
    const world = relayerWorld();
    world.script.deliveryFailures["base-sepolia"] = 1;
    const { id } = await world.submitOne();

    const first = (await world.relayer.advance(id)).unwrap();
    const second = (await world.relayer.advance(id)).unwrap();

    expect(first.view.status).toBe("In progress");
    expect(first.view.legs[0]?.status).toBe("Sending");
    expect(first.view.note).toContain("the RPC dropped the transaction");
    expect(first.retryAfterMs).toBe(2000);
    expect(second.view.status).toBe("Done");
    expect(second.view.note).toBeUndefined();
    expect(second.retryAfterMs).toBeUndefined();
    expect(world.sent().map(({ what }) => what)).toEqual([
      "submit",
      "receiveMessage",
      "receiveMessage",
      "mint_and_forward",
    ]);
  });

  it("lets the other Legs arrive while one waits, then finishes the one that waited", async () => {
    const world = relayerWorld();
    world.script.balances["arc-testnet"] = 3_000_000n;
    world.script.deliveryFailures["arc-testnet"] = 1;
    const { id } = await world.submitOne();

    const first = (await world.relayer.advance(id)).unwrap();
    const second = (await world.relayer.advance(id)).unwrap();

    expect(first.view.status).toBe("In progress");
    expect(first.view.legs.map(({ status }) => status)).toEqual(["Arrived", "Sending"]);
    expect(second.view.status).toBe("Done");
  });

  it("sends the message again when its delivery transaction reverted", async () => {
    const world = relayerWorld();
    world.script.deliveryReverts["base-sepolia"] = 1;
    const { id } = await world.submitOne();

    const first = (await world.relayer.advance(id)).unwrap();
    const second = (await world.relayer.advance(id)).unwrap();

    expect(first.retryAfterMs).toBe(2000);
    expect(second.view.status).toBe("Done");
    expect(world.sent().filter(({ what }) => what === "receiveMessage")).toHaveLength(2);
  });

  it("waits longer after each run that made no progress, up to a minute", async () => {
    const world = relayerWorld();
    world.script.deliveryFailures["base-sepolia"] = 1000;
    const { id } = await world.submitOne();

    const delays: Array<number | undefined> = [];
    for (let run = 0; run < 8; run += 1) {
      delays.push((await world.relayer.advance(id)).unwrap().retryAfterMs);
    }

    expect(delays).toEqual([2000, 2000, 4000, 8000, 16_000, 32_000, 60_000, 60_000]);
  });

  it("stops after 20 runs with no progress, and says so", async () => {
    const world = relayerWorld();
    world.script.deliveryFailures["base-sepolia"] = 1000;
    const { id } = await world.submitOne();

    const runs: Array<{ retryAfterMs: number | undefined; note: string | undefined }> = [];
    do {
      const { retryAfterMs, view } = (await world.relayer.advance(id)).unwrap();
      runs.push({ retryAfterMs, note: view.note });
    } while (runs.at(-1)?.retryAfterMs !== undefined && runs.length < 50);

    expect(runs).toHaveLength(21);
    expect(runs.at(-1)?.note).toContain("Ray stopped trying");
    expect((await world.relayer.status(id)).unwrap().status).toBe("In progress");
  });

  it("doesn't retry what would fail again, such as a Leg that failed while its message isn't marked used", async () => {
    const world = relayerWorld();
    world.script.outcomes["base-sepolia"] = FAILED_LEG;
    world.script.nonceStaysUnused = true;
    const { id } = await world.submitOne();

    const { view, retryAfterMs } = (await world.relayer.advance(id)).unwrap();

    expect(retryAfterMs).toBeUndefined();
    expect(view.status).toBe("In progress");
    expect(view.note).toContain("isn't marked as used");
  });
});

describe("the Stellar transaction", () => {
  it("is sent again later when Stellar is busy", async () => {
    const world = relayerWorld();
    world.script.submitFailure = "try-again-later";
    const { id } = await world.submitOne();

    const first = (await world.relayer.advance(id)).unwrap();
    world.script.submitFailure = "none";
    const second = (await world.relayer.advance(id)).unwrap();

    expect(first.view.status).toBe("In progress");
    expect(first.retryAfterMs).toBe(2000);
    expect(second.view.status).toBe("Done");
  });

  it("is looked up again when Stellar RPC hasn't seen it yet, and isn't called Failed", async () => {
    const world = relayerWorld();
    world.script.submitFailure = "not-found";
    const { id } = await world.submitOne();

    const first = (await world.relayer.advance(id)).unwrap();
    world.script.submitFailure = "none";
    const second = (await world.relayer.advance(id)).unwrap();

    expect(first.view.status).toBe("In progress");
    expect(first.view.note).toContain("hasn't seen the transaction yet");
    expect(first.retryAfterMs).toBe(2000);
    expect(second.view.status).toBe("Done");
  });

  it("keeps the saved progress when Iris doesn't answer after the transaction landed", async () => {
    const world = relayerWorld();
    world.script.irisFailures = 1;
    const { id } = await world.submitOne();

    const first = (await world.relayer.advance(id)).unwrap();
    const sentAfterFirst = world.sent().filter(({ what }) => what === "submit");
    const second = (await world.relayer.advance(id)).unwrap();

    expect(first.view.status).toBe("In progress");
    expect(first.view.withdraw.hash).toBe(id);
    expect(first.retryAfterMs).toBe(2000);
    expect(sentAfterFirst).toHaveLength(1);
    expect(second.view.status).toBe("Done");
    expect(world.sent().filter(({ what }) => what === "submit")).toHaveLength(1);
  });

  it("ends the Withdrawal Failed when the transaction fails on Stellar, with nothing sent to any chain", async () => {
    const world = relayerWorld();
    world.script.submitFailure = "failed-on-chain";
    const { id } = await world.submitOne();

    const { view, retryAfterMs } = (await world.relayer.advance(id)).unwrap();

    expect(view.status).toBe("Failed");
    expect(view.note).toContain("RayRouter panicked");
    expect(view.legs.map(({ status }) => status)).toEqual(["Failed"]);
    expect(retryAfterMs).toBeUndefined();
    expect(world.sent().map(({ what }) => what)).toEqual(["submit"]);
    expect((await world.relayer.history(OWNER, 0)).unwrap()[0]?.status).toBe("Failed");
  });
});

describe("mint_and_forward on Stellar", () => {
  it("is sent again when Stellar RPC hasn't seen it yet", async () => {
    const world = relayerWorld();
    world.script.mintFailures = 1;
    world.script.mintStatus = "NOT_FOUND";
    const { id } = await world.submitOne();

    const first = (await world.relayer.advance(id)).unwrap();
    const second = (await world.relayer.advance(id)).unwrap();

    expect(first.view.status).toBe("In progress");
    expect(first.retryAfterMs).toBe(2000);
    expect(second.view.status).toBe("Done");
  });

  it("is sent again when Stellar refuses it, for example because another Withdrawal used the sequence number", async () => {
    const world = relayerWorld();
    world.script.mintFailures = 1;
    const { id } = await world.submitOne();

    const first = (await world.relayer.advance(id)).unwrap();
    const second = (await world.relayer.advance(id)).unwrap();

    expect(first.view.status).toBe("In progress");
    expect(first.retryAfterMs).toBe(2000);
    expect(second.view.status).toBe("Done");
  });
});

const submitStellar = async (amount: bigint, stellarLeg: StellarLegResult = "sent") => {
  const world = relayerWorld();
  world.script.stellarLeg = stellarLeg;
  const signed = await world.quotedAndSigned(
    quoteRequest({ legs: [{ chain: "stellar-testnet", amount }] }),
  );
  const { id } = (await world.relayer.submit(signed)).unwrap();
  return { world, id };
};

describe("a Withdrawal of Stellar USDC", () => {
  it("ends Done after its one transaction, with no Circle step, from RayController's event", async () => {
    const { world, id } = await submitStellar(25_000_000n);

    const advanced = (await world.relayer.advance(id)).unwrap();

    expect(advanced.retryAfterMs).toBeUndefined();
    expect(advanced.view).toMatchObject({
      status: "Done",
      withdraw: { hash: "bumped-1" },
      legs: [],
      stellarLeg: {
        chain: "stellar-testnet",
        amount: "25000000",
        status: "Arrived",
        failure: undefined,
      },
      note: undefined,
    });
    expect(world.sent().map(({ what }) => what)).toEqual(["submit"]);
    expect((await world.relayer.advance(id)).unwrap().view).toEqual(advanced.view);
    expect(world.sent()).toHaveLength(1);
  });

  it("reads Failed when the Stellar Leg asks for more than the balance, and says nothing moved", async () => {
    const { world, id } = await submitStellar(40_000_000n, "aboveBalance");

    const advanced = (await world.relayer.advance(id)).unwrap();

    expect(advanced.view).toMatchObject({
      status: "Failed",
      stellarLeg: {
        status: "Failed",
        failure:
          "Nothing moved. The Stellar Receiving address held 3.00 USDC and the Leg asked for 4.00 USDC, so the money stays in your Unified Wallet.",
      },
    });
  });

  it("stops and says so when the transaction holds no Stellar Leg event", async () => {
    const { world, id } = await submitStellar(25_000_000n, "noEvent");

    const advanced = (await world.relayer.advance(id)).unwrap();

    expect(advanced.retryAfterMs).toBeUndefined();
    expect(advanced.view).toMatchObject({
      status: "In progress",
      stellarLeg: { status: "Sending" },
      note: expect.stringContaining("stellar_leg_sent"),
    });
  });
});

const submitBoth = async (stellarLeg: StellarLegResult) => {
  const world = relayerWorld();
  world.script.stellarLeg = stellarLeg;
  const signed = await world.quotedAndSigned(
    quoteRequest({
      legs: [
        { chain: "base-sepolia", amount: undefined },
        { chain: "stellar-testnet", amount: 25_000_000n },
      ],
    }),
  );
  const { id } = (await world.relayer.submit(signed)).unwrap();
  return { world, id };
};

describe("a Withdrawal of Stellar and EVM USDC", () => {
  it("ends Done once its Stellar Leg is sent and its EVM Leg is minted, all from one Owner transaction", async () => {
    const { world, id } = await submitBoth("sent");

    const advanced = (await world.relayer.advance(id)).unwrap();

    expect(advanced.view).toMatchObject({
      status: "Done",
      withdraw: { hash: "bumped-1" },
      legs: [{ chain: "base-sepolia", status: "Arrived" }],
      stellarLeg: { chain: "stellar-testnet", status: "Arrived" },
    });
    expect(world.sent().map(({ what }) => what)).toEqual([
      "submit",
      "receiveMessage",
      "mint_and_forward",
    ]);
  });

  it("reads Partly done when the Stellar Leg fails and the EVM Leg still arrives", async () => {
    const { world, id } = await submitBoth("aboveBalance");

    const advanced = (await world.relayer.advance(id)).unwrap();

    expect(advanced.view).toMatchObject({
      status: "Partly done",
      legs: [{ chain: "base-sepolia", status: "Arrived" }],
      stellarLeg: { status: "Failed" },
    });
  });
});
