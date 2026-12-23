import { Result } from "better-result";
import { describe, expect, it } from "vite-plus/test";
import { STELLAR_TESTNET, evmTestnet } from "../chains.ts";
import type { EvmChainName } from "../chains.ts";
import {
  EvmRpcError,
  NonceAlreadyUsedError,
  NotAWithdrawalError,
  StellarRpcError,
  createWithdrawalService,
  isSameWithdrawal,
  splitRequests,
  minLegAmountOn,
  withdrawalStatus,
} from "../withdrawals.ts";
import { withdrawalTotal } from "../relayer.ts";
import type {
  CctpAttestations,
  EvmChainClient,
  Landed,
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

type MintAnswer = "lands" | "nonceUsed" | "refused";

type StellarScript = {
  readonly mints?: ReadonlyArray<MintAnswer>;
  readonly failingReads?: "afterMint" | "afterQuote";
  readonly earlierMint?: Landed;
  readonly searchedFrom?: (fromLedger: number) => void;
};

const usdcReadFails = () =>
  Promise.resolve(
    Result.err(
      new StellarRpcError({
        operation: "getAssetBalance",
        message: "Stellar RPC getAssetBalance failed: 503",
        cause: undefined,
      }),
    ),
  );

function fakeStellar(script: StellarScript = {}): StellarClient {
  let recipientUsdc = 0n;
  let minted = false;
  let mintCalls = 0;
  let recipientReads = 0;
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
          events: (built?.stellarAmount ?? 0n) > 0n ? STELLAR_LEG_SENT : [],
        }),
      ),
    mintAndForward: () => {
      const answer = script.mints?.[mintCalls] ?? script.mints?.at(-1) ?? "lands";
      mintCalls += 1;
      if (answer === "nonceUsed") {
        return Promise.resolve(
          Result.err(new NonceAlreadyUsedError({ nonce: "0x01", cause: undefined })),
        );
      }
      if (answer === "refused") {
        return Promise.resolve(
          Result.err(
            new StellarRpcError({
              operation: "prepareTransaction",
              message: "Stellar RPC prepareTransaction failed: HostError: Error(Contract, #7)",
              cause: undefined,
            }),
          ),
        );
      }
      recipientUsdc += 49_000_000n;
      minted = true;
      return Promise.resolve(Result.ok({ hash: "mint-hash", ledger: 8 }));
    },
    findMint: (_burn, fromLedger) => {
      script.searchedFrom?.(fromLedger);
      return Promise.resolve(Result.ok(script.earlierMint));
    },
    xlmBalance: () => Promise.resolve(Result.ok(100n)),
    usdcBalance: (address) => {
      if (address.startsWith("C")) {
        return Promise.resolve(Result.ok(30_000_000n));
      }
      recipientReads += 1;
      return (script.failingReads === "afterQuote" && recipientReads > 1) ||
        (minted && script.failingReads === "afterMint")
        ? usdcReadFails()
        : Promise.resolve(Result.ok(recipientUsdc));
    },
  };
}

const legMessageTo = (domain: number) =>
  attestedIn("threeLegs").filter(({ header }) => header.destinationDomain === domain);

const attestations: CctpAttestations = {
  fastTransferFeeBps: () => Promise.resolve(Result.ok(1.3)),
  waitForAttestation: ({ sourceDomain }) =>
    Promise.resolve(Result.ok(sourceDomain === 27 ? legMessageTo(6) : attestedIn("baseBurn"))),
};

const withdrawals = (base: ChainScript, stellar: StellarScript = {}) =>
  createWithdrawalService({
    now: () => 0,
    chains: {
      "base-sepolia": fakeChain("base-sepolia", base),
      "arbitrum-sepolia": fakeChain("arbitrum-sepolia", { balance: 0n }),
      "arc-testnet": fakeChain("arc-testnet", { balance: 0n }),
    },
    stellar: fakeStellar(stellar),
    attestations,
    log: () => undefined,
  });

const runToEnd = async (base: ChainScript, stellar: StellarScript = {}) => {
  const service = withdrawals(base, stellar);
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

  it("ends a Leg minted with its hash when the USDC read after mint_and_forward fails", async () => {
    const { relayed } = await runToEnd({ balance: 49_000_000n }, { failingReads: "afterMint" });

    expect(relayed.stuck).toEqual([]);
    const [leg] = relayed.progress.legs;
    expect(leg?.stage === "minted" && leg.mint).toEqual({
      hash: "mint-hash",
      ledger: 8,
      recipientUsdcBefore: "0",
      recipientUsdcAfter: undefined,
    });
    expect(withdrawalStatus(relayed.progress.legs)).toBe("Done");
  });

  it("ends a Leg minted with its hash when both USDC reads around mint_and_forward fail", async () => {
    const { relayed } = await runToEnd({ balance: 49_000_000n }, { failingReads: "afterQuote" });

    const [leg] = relayed.progress.legs;
    expect(leg?.stage === "minted" && leg.mint).toEqual({ hash: "mint-hash", ledger: 8 });
    expect(withdrawalStatus(relayed.progress.legs)).toBe("Done");
  });

  it("ends a Leg left burnAttested minted on the next run, from the mint found after the Withdrawal's ledger", async () => {
    const searched: Array<number> = [];
    const { relayed: first } = await runToEnd(
      { balance: 49_000_000n },
      {
        mints: ["refused", "nonceUsed"],
        earlierMint: { hash: "earlier-mint", ledger: 9 },
        searchedFrom: (fromLedger) => searched.push(fromLedger),
      },
    );
    expect(first.progress.legs.map((leg) => leg.stage)).toEqual(["burnAttested"]);

    const service = withdrawals(
      { balance: 49_000_000n },
      {
        mints: ["nonceUsed"],
        earlierMint: { hash: "earlier-mint", ledger: 9 },
        searchedFrom: (fromLedger) => searched.push(fromLedger),
      },
    );
    const second = (await service.carry(first.progress, () => undefined)).unwrap();

    expect(second.stuck).toEqual([]);
    const [leg] = second.progress.legs;
    expect(leg?.stage === "minted" && leg.mint).toEqual({ hash: "earlier-mint", ledger: 9 });
    expect(searched).toEqual([7]);
    expect(withdrawalStatus(second.progress.legs)).toBe("Done");
  });

  it("ends a Leg minted with the earlier mint when mint_and_forward finds its nonce used", async () => {
    const { relayed } = await runToEnd(
      { balance: 49_000_000n },
      { mints: ["nonceUsed"], earlierMint: { hash: "earlier-mint", ledger: 9 } },
    );

    expect(relayed.stuck).toEqual([]);
    const [leg] = relayed.progress.legs;
    expect(leg?.stage === "minted" && leg.mint).toEqual({ hash: "earlier-mint", ledger: 9 });
    expect(withdrawalStatus(relayed.progress.legs)).toBe("Done");
  });

  it("ends a Leg minted with no hash when its nonce is used and the earlier mint can't be found", async () => {
    const { relayed } = await runToEnd({ balance: 49_000_000n }, { mints: ["nonceUsed"] });

    expect(relayed.stuck).toEqual([]);
    const [leg] = relayed.progress.legs;
    expect(leg?.stage === "minted" && leg.mint).toEqual({ receivedEarlier: true });
    expect(withdrawalStatus(relayed.progress.legs)).toBe("Done");
  });

  it("keeps a Leg burnAttested when mint_and_forward fails for another reason", async () => {
    const { relayed } = await runToEnd({ balance: 49_000_000n }, { mints: ["refused"] });

    expect(relayed.stuck).toEqual([
      {
        chain: "base-sepolia",
        message: "Stellar RPC prepareTransaction failed: HostError: Error(Contract, #7)",
        retryable: true,
      },
    ]);
    expect(relayed.progress.legs.map((leg) => leg.stage)).toEqual(["burnAttested"]);
    expect(withdrawalStatus(relayed.progress.legs)).toBe("In progress");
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

describe("isSameWithdrawal", () => {
  const saved = {
    recipient: OWNER,
    legs: [
      {
        stage: "sending",
        chain: "base-sepolia",
        domain: 6,
        amount: "2000000",
        maxFee: "200",
      },
    ],
    stellarLeg: { stage: "sending", amount: "30000000" },
  } as const;

  it.for([
    [
      "the Stellar Leg last",
      [
        { chain: "base-sepolia", amount: 2_000_000n },
        { chain: "stellar-testnet", amount: 30_000_000n },
      ],
    ],
    [
      "the Stellar Leg first",
      [
        { chain: "stellar-testnet", amount: 30_000_000n },
        { chain: "base-sepolia", amount: 2_000_000n },
      ],
    ],
    [
      "no amounts",
      [
        { chain: "base-sepolia", amount: undefined },
        { chain: "stellar-testnet", amount: undefined },
      ],
    ],
  ] as const)("takes the saved Stellar and EVM Legs back in any order, with %s", ([, legs]) => {
    expect(isSameWithdrawal(saved, { legs, recipient: undefined })).toBe(true);
  });

  it.for([
    [
      "another amount",
      [
        { chain: "base-sepolia", amount: 2_000_000n },
        { chain: "stellar-testnet", amount: 1n },
      ],
    ],
    [
      "one chain twice",
      [
        { chain: "base-sepolia", amount: undefined },
        { chain: "base-sepolia", amount: undefined },
      ],
    ],
    ["a Leg missing", [{ chain: "base-sepolia", amount: undefined }]],
  ] as const)("refuses a request with %s", ([, legs]) => {
    expect(isSameWithdrawal(saved, { legs, recipient: undefined })).toBe(false);
  });
});

describe("minLegAmountOn", () => {
  it("is 1 USDC on an EVM chain and 1 USDC in 7-decimal units on Stellar", () => {
    expect(minLegAmountOn("base-sepolia")).toBe(1_000_000n);
    expect(minLegAmountOn("stellar-testnet")).toBe(10_000_000n);
  });
});

describe("withdrawalTotal", () => {
  it("adds the EVM Legs and the Stellar Leg in 7-decimal units", () => {
    expect(
      withdrawalTotal({
        legs: [{ chain: "base-sepolia", amount: "2500000" }],
        stellarLeg: { chain: "stellar-testnet", amount: "30000001" },
      }),
    ).toEqual({ units: "55000001", decimals: 7 });
  });

  it("adds EVM Legs alone in 6-decimal units", () => {
    expect(
      withdrawalTotal({
        legs: [
          { chain: "base-sepolia", amount: "2500000" },
          { chain: "arc-testnet", amount: "1000000" },
        ],
        stellarLeg: undefined,
      }),
    ).toEqual({ units: "3500000", decimals: 6 });
  });
});

describe("a Withdrawal of Stellar and EVM USDC", () => {
  it("sends its Stellar Leg in the one RayController.withdraw, then carries its EVM Leg through Circle", async () => {
    const service = withdrawals({ balance: 49_000_000n });
    const quoted = (
      await service.quote({
        owner: OWNER,
        index: 0,
        recipient: OWNER,
        legs: [
          { chain: "base-sepolia", amount: undefined },
          { chain: "stellar-testnet", amount: 25_000_000n },
        ],
      })
    ).unwrap();

    const relayed = (
      await service.run(quoted, {
        sign: (xdr) => Result.ok(`${xdr}+signed`),
        save: () => undefined,
      })
    ).unwrap();

    expect(relayed.stuck).toEqual([]);
    expect(relayed.progress.stellarLeg?.stage).toBe("sent");
    expect(relayed.progress.legs.map(({ chain, stage }) => [chain, stage])).toEqual([
      ["base-sepolia", "minted"],
    ]);
    expect(withdrawalStatus(relayed.progress.legs, relayed.progress.stellarLeg)).toBe("Done");
  });
});

describe("splitRequests", () => {
  it.for([
    ["no chain", [], { kind: "every" }, undefined],
    [
      "EVM chains only",
      [{ chain: "base-sepolia", amount: 2n }],
      { kind: "these", legs: [{ chain: "base-sepolia", amount: 2n }] },
      undefined,
    ],
    ["Stellar only", [{ chain: "stellar-testnet", amount: 3n }], { kind: "none" }, { amount: 3n }],
    [
      "Stellar and an EVM chain",
      [
        { chain: "stellar-testnet", amount: undefined },
        { chain: "arc-testnet", amount: undefined },
      ],
      { kind: "these", legs: [{ chain: "arc-testnet", amount: undefined }] },
      { amount: undefined },
    ],
  ] as const)("names the EVM Legs to plan for %s", ([, requests, evm, stellar]) => {
    expect(splitRequests(requests)).toEqual({ evm, stellar });
  });
});
