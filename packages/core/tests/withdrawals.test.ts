import { Result } from "better-result";
import { describe, expect, it } from "vite-plus/test";
import { STELLAR_TESTNET, evmTestnet } from "../chains.ts";
import type { EvmChainName } from "../chains.ts";
import {
  EvmRpcError,
  NotAWithdrawalError,
  createWithdrawalService,
  withdrawalStatus,
} from "../withdrawals.ts";
import type {
  CctpAttestations,
  EvmChainClient,
  LegOutcome,
  StellarClient,
  WithdrawCall,
  WithdrawalProgress,
} from "../withdrawals.ts";
import { attestedIn } from "./attested.ts";

const OWNER = "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP";
const RELAYER = "0x0000000000000000000000000000000000000009";
const DELIVERY = `0x${"de".repeat(32)}` as const;

type ChainScript = {
  readonly balance: bigint;
  readonly outcome?: LegOutcome;
  readonly deliverFails?: boolean;
};

function fakeChain(name: EvmChainName, script: ChainScript): EvmChainClient {
  let delivered = false;
  return {
    chain: evmTestnet(name),
    relayer: RELAYER,
    hasRayFactory: () => Promise.resolve(Result.ok(true)),
    usdcBalance: () => Promise.resolve(Result.ok(script.balance)),
    isDelivered: () => Promise.resolve(Result.ok(delivered)),
    deliver: () => {
      if (script.deliverFails === true) {
        return Promise.resolve(
          Result.err(
            new EvmRpcError({
              chain: name,
              operation: "receiveMessage",
              message: "out of gas",
              cause: undefined,
            }),
          ),
        );
      }
      delivered = true;
      return Promise.resolve(Result.ok(DELIVERY));
    },
    redelivery: () =>
      Promise.resolve(Result.ok({ status: "refused", reason: "Nonce already used" })),
    legOutcome: () =>
      Promise.resolve(
        Result.ok(script.outcome ?? { status: "burned", amount: script.balance, maxFee: 0n }),
      ),
  };
}

const STELLAR_LEG_SENT = [
  {
    contract: STELLAR_TESTNET.rayController,
    topics: ["stellar_leg_sent", OWNER, 0],
    data: { amount: 25_000_000n, recipient: OWNER },
  },
];

function fakeStellar(): StellarClient {
  let recipientUsdc = 0n;
  let built: WithdrawCall | undefined;
  return {
    feeSource: "GFEE",
    buildWithdrawal: (call) => {
      built = call;
      return Promise.resolve(Result.ok("unsigned"));
    },
    inspectWithdrawal: () => Result.err(new NotAWithdrawalError({ reason: "this is a fake" })),
    simulateWithdrawal: () => Promise.resolve(Result.ok(undefined)),
    feeBump: (signed) => Result.ok({ xdr: `${signed}+bumped`, hash: "withdraw-hash" }),
    findTransaction: () => Promise.resolve(Result.ok(undefined)),
    submit: () =>
      Promise.resolve(
        Result.ok({
          hash: "withdraw-hash",
          ledger: 7,
          events: built?.contract === "RayController" ? STELLAR_LEG_SENT : [],
        }),
      ),
    mintAndForward: () => {
      recipientUsdc += 49_000_000n;
      return Promise.resolve(Result.ok({ hash: "mint-hash", ledger: 8 }));
    },
    xlmBalance: () => Promise.resolve(Result.ok(100n)),
    usdcBalance: (address) =>
      Promise.resolve(Result.ok(address.startsWith("C") ? 30_000_000n : recipientUsdc)),
  };
}

const legMessageTo = (domain: number) =>
  attestedIn("threeLegs").filter(({ header }) => header.destinationDomain === domain);

const attestations: CctpAttestations = {
  fastTransferFeeBps: () => Promise.resolve(Result.ok(1.3)),
  waitForAttestation: ({ sourceDomain }) =>
    Promise.resolve(Result.ok(sourceDomain === 27 ? legMessageTo(6) : attestedIn("baseBurn"))),
};

const withdrawals = (base: ChainScript) =>
  createWithdrawalService({
    now: () => 0,
    chains: {
      "base-sepolia": fakeChain("base-sepolia", base),
      "arbitrum-sepolia": fakeChain("arbitrum-sepolia", { balance: 0n }),
      "arc-testnet": fakeChain("arc-testnet", { balance: 0n }),
    },
    stellar: fakeStellar(),
    attestations,
    log: () => undefined,
  });

const runToEnd = async (base: ChainScript) => {
  const service = withdrawals(base);
  const saved: Array<WithdrawalProgress> = [];
  const quoted = (
    await service.quote({ owner: OWNER, index: 0, recipient: OWNER, legs: [] })
  ).unwrap();
  const relayed = (
    await service.run(quoted, {
      sign: (xdr) => Result.ok(`${xdr}+signed`),
      save: (progress) => saved.push(progress),
    })
  ).unwrap();
  return { quoted, relayed, saved };
};

describe("a Withdrawal", () => {
  it("quotes one Leg per chain that holds 1 USDC, with a max fee from Iris", async () => {
    const { quoted } = await runToEnd({ balance: 49_000_000n });

    expect(quoted.legs).toEqual([
      {
        stage: "sending",
        chain: "base-sepolia",
        domain: 6,
        amount: "49000000",
        maxFee: "7644",
        feeBps: 1.3,
        balance: "49000000",
      },
    ]);
  });

  it("is signed by the Owner, fee-bumped, sent and carried to Stellar", async () => {
    const { relayed, saved } = await runToEnd({ balance: 49_000_000n });

    expect(relayed.stuck).toEqual([]);
    expect(relayed.progress.withdrawal).toMatchObject({
      signedXdr: "unsigned+signed",
      feeBumpXdr: "unsigned+signed+bumped",
      hash: "withdraw-hash",
      ledger: 7,
    });
    expect(relayed.progress.legs.map((leg) => leg.stage)).toEqual(["minted"]);
    expect(withdrawalStatus(relayed.progress.legs)).toBe("Done");
    expect(saved.map((progress) => progress.stage).slice(0, 2)).toEqual(["signed", "submitted"]);
  });

  it("records a Leg that RayAccount refused as Failed, once the message can't be delivered again", async () => {
    const { relayed } = await runToEnd({
      balance: 49_000_000n,
      outcome: { status: "failed", amount: 49_000_000n, balance: 1n },
    });

    const [leg] = relayed.progress.legs;
    expect(leg?.stage === "failed" && leg.failure).toEqual({
      amount: "49000000",
      balance: "1",
      redeliveryRefused: "Nonce already used",
    });
    expect(withdrawalStatus(relayed.progress.legs)).toBe("Failed");
  });

  it("keeps a Leg at its last step when a chain call fails, so a rerun carries on", async () => {
    const { relayed, saved } = await runToEnd({ balance: 49_000_000n, deliverFails: true });

    expect(relayed.stuck).toEqual([
      { chain: "base-sepolia", message: "out of gas", retryable: true },
    ]);
    expect(relayed.progress.legs.map((leg) => leg.stage)).toEqual(["attested"]);
    expect(saved.at(-1)?.legs.map((leg) => leg.stage)).toEqual(["attested"]);
  });

  it("refuses to start when no chain holds 1 USDC", async () => {
    const quoted = await withdrawals({ balance: 1n }).quote({
      owner: OWNER,
      index: 0,
      recipient: OWNER,
      legs: [],
    });

    expect(quoted.isErr() && quoted.error._tag).toBe("NothingToWithdrawError");
  });
});

describe("a Withdrawal of Stellar USDC", () => {
  it("is one RayController.withdraw that ends with its Stellar Leg sent, with no Circle step", async () => {
    const service = withdrawals({ balance: 0n });
    const quoted = (
      await service.quote({
        owner: OWNER,
        index: 0,
        recipient: OWNER,
        legs: [{ chain: "stellar-testnet", amount: 25_000_000n }],
      })
    ).unwrap();

    const relayed = (
      await service.run(quoted, {
        sign: (xdr) => Result.ok(`${xdr}+signed`),
        save: () => undefined,
      })
    ).unwrap();

    expect(quoted.stellarLeg).toEqual({
      stage: "sending",
      amount: "25000000",
      balance: "30000000",
    });
    expect(relayed.progress.stellarLeg).toEqual({
      stage: "sent",
      amount: "25000000",
      balance: "30000000",
    });
    expect(relayed.progress.legs).toEqual([]);
    expect(withdrawalStatus(relayed.progress.legs, relayed.progress.stellarLeg)).toBe("Done");
  });
});
