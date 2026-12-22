import { Result, panic } from "better-result";
import { STELLAR_TESTNET, evmTestnet } from "../chains.ts";
import type { EvmChainName } from "../chains.ts";
import { createRelayerService } from "../relayer.ts";
import {
  DeliveryRevertedError,
  EvmRpcError,
  IrisTimeoutError,
  NotAWithdrawalError,
  StellarTransactionError,
  TransactionXdrError,
  WithdrawalSimulationError,
} from "../withdrawals.ts";
import type {
  LegRequest,
  CctpAttestations,
  EvmChainClient,
  LegOutcome,
  StellarClient,
  WithdrawCall,
  WithdrawContract,
} from "../withdrawals.ts";
import { stellarReceivingAddress, walletId } from "../wallets.ts";
import { attestedIn } from "./attested.ts";
import { testDatabase } from "./database.ts";

export const OWNER = "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP";
export const OTHER_G = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
export const START = Date.UTC(2026, 11, 20, 12, 0, 0);
const DELIVERY = `0x${"de".repeat(32)}` as const;
const RELAYER = "0x0000000000000000000000000000000000000009";

type Wire = {
  readonly nonce: number;
  readonly contract: WithdrawContract;
  readonly stellarAmount: string;
  readonly owner: string;
  readonly index: number;
  readonly recipient: string;
  readonly legs: ReadonlyArray<{
    readonly domain: number;
    readonly amount: string;
    readonly maxFee: string;
  }>;
  readonly expiresAt: number;
  readonly signed: boolean;
};

export type StellarLegResult = "sent" | "aboveBalance" | "noEvent";

export type Script = {
  balances: Record<EvmChainName, bigint>;
  stellarBalance: bigint;
  stellarLeg: StellarLegResult;
  trustline: bigint | undefined;
  deliveryFailures: Record<EvmChainName, number>;
  outcomes: Partial<Record<EvmChainName, LegOutcome>>;
  deliveryReverts: Record<EvmChainName, number>;
  mintFailures: number;
  mintStatus: string;
  submitFailure: "none" | "try-again-later" | "not-found" | "failed-on-chain";
  irisFailures: number;
  simulationFailure: boolean;
  nonceStaysUnused: boolean;
};

export type World = ReturnType<typeof relayerWorld>;

const isWire = (value: unknown): value is Wire =>
  typeof value === "object" && value !== null && "nonce" in value && "legs" in value;

const wire = (xdr: string): Wire => {
  const parsed: unknown = JSON.parse(xdr);
  return isWire(parsed) ? parsed : panic(`${xdr} isn't a fake transaction`);
};

const ownerSigns = (unsignedXdr: string, changes: Partial<Wire> = {}): string =>
  JSON.stringify({ ...wire(unsignedXdr), signed: true, ...changes });

const stellarReceivingAddresses: ReadonlySet<string> = new Set(
  [0, 1, 2].map((index) => stellarReceivingAddress(walletId(OWNER, index))),
);

export function relayerWorld() {
  let clock = START;
  let quotes = 0;
  const script: Script = {
    balances: { "base-sepolia": 49_000_000n, "arbitrum-sepolia": 0n, "arc-testnet": 0n },
    stellarBalance: 30_000_000n,
    stellarLeg: "sent",
    trustline: 0n,
    deliveryFailures: { "base-sepolia": 0, "arbitrum-sepolia": 0, "arc-testnet": 0 },
    deliveryReverts: { "base-sepolia": 0, "arbitrum-sepolia": 0, "arc-testnet": 0 },
    outcomes: {},
    mintFailures: 0,
    mintStatus: "ERROR",
    submitFailure: "none",
    irisFailures: 0,
    simulationFailure: false,
    nonceStaysUnused: false,
  };
  const delivered = new Set<string>();
  const reverted = new Set<EvmChainName>();
  const sent: Array<{ readonly what: string; readonly chain?: EvmChainName }> = [];

  const chain = (name: EvmChainName): EvmChainClient => ({
    chain: evmTestnet(name),
    relayer: RELAYER,
    hasRayFactory: () => Promise.resolve(Result.ok(true)),
    usdcBalance: () => Promise.resolve(Result.ok(script.balances[name])),
    isDelivered: ({ header }) =>
      Promise.resolve(Result.ok(!script.nonceStaysUnused && delivered.has(header.nonce))),
    deliver: ({ header }) => {
      sent.push({ what: "receiveMessage", chain: name });
      if (script.deliveryFailures[name] > 0) {
        script.deliveryFailures[name] -= 1;
        return Promise.resolve(
          Result.err(
            new EvmRpcError({
              chain: name,
              operation: "receiveMessage",
              message: "the RPC dropped the transaction",
              cause: undefined,
            }),
          ),
        );
      }
      if (script.deliveryReverts[name] > 0) {
        script.deliveryReverts[name] -= 1;
        reverted.add(name);
      } else {
        delivered.add(header.nonce);
      }
      return Promise.resolve(Result.ok(DELIVERY));
    },
    redelivery: () =>
      Promise.resolve(Result.ok({ status: "refused", reason: "Nonce already used" })),
    legOutcome: () => {
      if (reverted.delete(name)) {
        return Promise.resolve(
          Result.err(new DeliveryRevertedError({ hash: DELIVERY, message: "out of gas" })),
        );
      }
      return Promise.resolve(
        Result.ok(
          script.outcomes[name] ?? { status: "burned", amount: script.balances[name], maxFee: 0n },
        ),
      );
    },
  });

  const eventsOf = (bumpedXdr: string) => {
    const signed = wire(bumpedXdr.replace("+bumped", ""));
    const amount = BigInt(signed.stellarAmount);
    if (signed.contract !== "RayController" || script.stellarLeg === "noEvent") {
      return [];
    }
    const topics = (name: string) => [name, signed.owner, signed.index];
    return script.stellarLeg === "sent"
      ? [
          {
            contract: STELLAR_TESTNET.usdc,
            topics: ["transfer", "C…", signed.recipient, "USDC:GBBD…"],
            data: amount,
          },
          {
            contract: STELLAR_TESTNET.rayController,
            topics: topics("stellar_leg_sent"),
            data: { amount, recipient: signed.recipient },
          },
        ]
      : [
          {
            contract: STELLAR_TESTNET.rayController,
            topics: topics("stellar_leg_failed"),
            data: {
              amount,
              balance: script.stellarBalance,
              reason: ["AboveBalance"],
              recipient: signed.recipient,
            },
          },
        ];
  };

  const stellar: StellarClient = {
    feeSource: "GFEE",
    buildWithdrawal: (call: WithdrawCall, expiresAt) => {
      quotes += 1;
      const unsigned: Wire = {
        nonce: quotes,
        contract: call.contract,
        stellarAmount: call.stellarAmount.toString(),
        owner: call.owner,
        index: call.index,
        recipient: call.recipient,
        legs: call.legs.map((leg) => ({
          domain: leg.domain,
          amount: leg.amount.toString(),
          maxFee: leg.maxFee.toString(),
        })),
        expiresAt,
        signed: false,
      };
      return Promise.resolve(Result.ok(JSON.stringify(unsigned)));
    },
    inspectWithdrawal: (signedXdr) => {
      const parsed = Result.try({
        try: () => wire(signedXdr),
        catch: (cause) => new TransactionXdrError({ message: "not XDR", cause }),
      });
      return parsed.andThen((signed) =>
        signed.signed
          ? Result.ok({
              contract: signed.contract,
              stellarAmount: BigInt(signed.stellarAmount),
              owner: signed.owner,
              index: signed.index,
              recipient: signed.recipient,
              legs: signed.legs.map((leg) => ({
                domain: leg.domain,
                amount: BigInt(leg.amount),
                maxFee: BigInt(leg.maxFee),
              })),
              expiresAt: signed.expiresAt,
              hash: `inner-${signed.nonce}`,
            })
          : Result.err(new NotAWithdrawalError({ reason: "the Owner didn't sign it" })),
      );
    },
    simulateWithdrawal: (signedXdr) =>
      Promise.resolve(
        script.simulationFailure
          ? Result.err(
              new WithdrawalSimulationError({
                owner: wire(signedXdr).owner,
                message: "RayRouter would refuse this withdrawal",
              }),
            )
          : Result.ok(undefined),
      ),
    feeBump: (signed) =>
      Result.ok({ xdr: `${signed}+bumped`, hash: `bumped-${wire(signed).nonce}` }),
    findTransaction: () => Promise.resolve(Result.ok(undefined)),
    submit: (bumpedXdr) => {
      sent.push({ what: "submit" });
      const hash = `bumped-${wire(bumpedXdr.replace("+bumped", "")).nonce}`;
      if (script.submitFailure === "try-again-later") {
        return Promise.resolve(
          Result.err(
            new StellarTransactionError({
              hash,
              status: "TRY_AGAIN_LATER",
              message: "Stellar is busy",
            }),
          ),
        );
      }
      if (script.submitFailure === "not-found") {
        return Promise.resolve(
          Result.err(
            new StellarTransactionError({
              hash,
              status: "NOT_FOUND",
              message: "Stellar RPC hasn't seen the transaction yet",
            }),
          ),
        );
      }
      if (script.submitFailure === "failed-on-chain") {
        return Promise.resolve(
          Result.err(
            new StellarTransactionError({
              hash,
              status: "FAILED",
              message: "RayRouter panicked",
            }),
          ),
        );
      }
      return Promise.resolve(Result.ok({ hash, ledger: 7, events: eventsOf(bumpedXdr) }));
    },
    mintAndForward: () => {
      sent.push({ what: "mint_and_forward" });
      if (script.mintFailures > 0) {
        script.mintFailures -= 1;
        return Promise.resolve(
          Result.err(
            new StellarTransactionError({
              hash: "",
              status: script.mintStatus,
              message: "Stellar refused it with txBAD_SEQ",
            }),
          ),
        );
      }
      return Promise.resolve(Result.ok({ hash: "mint-hash", ledger: 8 }));
    },
    xlmBalance: () => Promise.resolve(Result.ok(100n)),
    usdcBalance: (address) =>
      Promise.resolve(
        Result.ok(
          stellarReceivingAddresses.has(address) ? script.stellarBalance : script.trustline,
        ),
      ),
  };

  const legMessages = attestedIn("threeLegs");
  const attestations: CctpAttestations = {
    fastTransferFeeBps: () => Promise.resolve(Result.ok(1.3)),
    waitForAttestation: ({ sourceDomain, txHash }) => {
      if (script.irisFailures > 0) {
        script.irisFailures -= 1;
        return Promise.resolve(
          Result.err(
            new IrisTimeoutError({
              sourceDomain,
              txHash,
              timeoutMs: 45_000,
              lastAnswer: "HTTP 404",
              message: "Circle Iris didn't attest in time",
            }),
          ),
        );
      }
      return Promise.resolve(Result.ok(sourceDomain === 27 ? legMessages : attestedIn("baseBurn")));
    },
  };

  const relayer = createRelayerService({
    db: testDatabase(),
    now: () => clock,
    chains: {
      "base-sepolia": chain("base-sepolia"),
      "arbitrum-sepolia": chain("arbitrum-sepolia"),
      "arc-testnet": chain("arc-testnet"),
    },
    stellar,
    attestations,
    log: () => undefined,
  });

  const quotedAndSigned = async (
    request: Request = quoteRequest(),
    changes: Partial<Wire> = {},
  ): Promise<string> => ownerSigns((await relayer.quote(request)).unwrap().transaction, changes);

  const submitMany = async (count: number, index = 0): Promise<ReadonlyArray<boolean>> => {
    const accepted: Array<boolean> = [];
    for (let n = 0; n < count; n += 1) {
      const signed = await quotedAndSigned(quoteRequest({ index }));
      accepted.push((await relayer.submit(signed)).isOk());
    }
    return accepted;
  };

  const submitOne = async () => (await relayer.submit(await quotedAndSigned())).unwrap();

  return {
    relayer,
    quotedAndSigned,
    submitOne,
    submitMany,
    script,
    sent: () => sent,
    advanceClock: (ms: number) => {
      clock += ms;
    },
    ownerSigns,
  };
}

export type { Wire };

type Request = {
  readonly owner: string;
  readonly index: number;
  readonly recipient: string;
  readonly legs: ReadonlyArray<LegRequest>;
};

export const quoteRequest = (overrides: Partial<Request> = {}): Request => ({
  owner: OWNER,
  index: 0,
  recipient: OWNER,
  legs: [],
  ...overrides,
});
