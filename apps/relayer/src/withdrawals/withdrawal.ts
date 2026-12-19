import { Result, TaggedError } from "better-result";
import type { Address, Hex } from "viem";
import type { AttestedMessage } from "../cctp/iris.ts";
import { EVM_TESTNETS } from "../testnet.ts";
import type { EvmTestnet, EvmTestnetName } from "../testnet.ts";

export type LegRequest = {
  readonly arg: string;
  readonly chain: EvmTestnet;
  readonly amount: bigint | undefined;
};

export type PlannedLeg = {
  readonly chain: EvmTestnetName;
  readonly domain: number;
  readonly amount: bigint;
  readonly balance: bigint;
};

export type LegQuote = {
  readonly chain: EvmTestnetName;
  readonly domain: number;
  readonly amount: string;
  readonly maxFee: string;
  readonly feeBps: number;
  readonly balance: string;
};

export type Delivery = { readonly hash: Hex; readonly relayer: Address };

export type Mint = {
  readonly hash: string;
  readonly ledger: number;
  readonly recipientUsdcBefore: string;
  readonly recipientUsdcAfter: string;
};

export type LegFailure = {
  readonly amount: string;
  readonly balance: string;
  readonly redeliveryRefused: string;
};

type Attested = LegQuote & { readonly message: AttestedMessage };
type Delivered = Attested & { readonly delivery: Delivery };
type BurnAttested = Delivered & { readonly burn: AttestedMessage };

export type LegProgress =
  | (LegQuote & { readonly stage: "sending" })
  | (Attested & { readonly stage: "attested" })
  | (Delivered & { readonly stage: "delivered" | "burned" })
  | (BurnAttested & { readonly stage: "burnAttested" })
  | (BurnAttested & { readonly stage: "minted"; readonly mint: Mint })
  | (Delivered & { readonly stage: "failed"; readonly failure: LegFailure });

export type LegStatus = "Sending" | "Arrived" | "Failed";

export type WithdrawalStatus = "In progress" | "Done" | "Partly done" | "Failed";

export type Balances = Readonly<Record<EvmTestnetName, bigint>>;

export class LegArgumentError extends TaggedError("LegArgumentError")<{
  arg: string;
  message: string;
}> {}

export class NothingToWithdrawError extends TaggedError("NothingToWithdrawError")<{
  balances: string;
  message: string;
}> {}

export const MIN_LEG_AMOUNT = 1_000_000n;

const LEG_ARG = /^([a-z-]+)(?:=(\d+))?$/;

export function parseLegArgs(
  args: ReadonlyArray<string>,
): Result<ReadonlyArray<LegRequest>, LegArgumentError> {
  return Result.all(args.map(parseLegArg)).andThen((requests) => {
    const repeated = requests.find(
      (request, at) => requests.findIndex((other) => other.chain === request.chain) !== at,
    );
    return repeated === undefined
      ? Result.ok(requests)
      : Result.err(
          new LegArgumentError({
            arg: repeated.arg,
            message: `--leg ${repeated.arg} names ${repeated.chain.label} a second time, and a Withdrawal has one Leg per chain`,
          }),
        );
  });
}

function parseLegArg(arg: string): Result<LegRequest, LegArgumentError> {
  const [, name, amount] = LEG_ARG.exec(arg) ?? [];
  const chain = EVM_TESTNETS.find((testnet) => testnet.name === name);
  if (chain === undefined) {
    return Result.err(
      new LegArgumentError({
        arg,
        message: `--leg ${arg} isn't a Ray chain with an optional amount in USDC subunits, such as arc-testnet=5000000. The chains are ${EVM_TESTNETS.map((testnet) => testnet.name).join(", ")}`,
      }),
    );
  }
  return Result.ok({ arg, chain, amount: amount === undefined ? undefined : BigInt(amount) });
}

export function planLegs(
  balances: Balances,
  requests: ReadonlyArray<LegRequest>,
): Result<ReadonlyArray<PlannedLeg>, LegArgumentError | NothingToWithdrawError> {
  if (requests.length > 0) {
    return Result.all(requests.map((request) => plannedLeg(balances, request)));
  }
  const legs = EVM_TESTNETS.filter((chain) => balances[chain.name] >= MIN_LEG_AMOUNT).map(
    (chain) => ({
      chain: chain.name,
      domain: chain.domain,
      amount: balances[chain.name],
      balance: balances[chain.name],
    }),
  );
  return legs.length > 0
    ? Result.ok(legs)
    : Result.err(
        new NothingToWithdrawError({
          balances: JSON.stringify(balances, (_, value: unknown) =>
            typeof value === "bigint" ? value.toString() : value,
          ),
          message: `No chain holds the ${MIN_LEG_AMOUNT} USDC subunits a Leg needs. Fund the Receiving address first`,
        }),
      );
}

function plannedLeg(
  balances: Balances,
  { arg, chain, amount }: LegRequest,
): Result<PlannedLeg, LegArgumentError> {
  const balance = balances[chain.name];
  const leg = { chain: chain.name, domain: chain.domain, amount: amount ?? balance, balance };
  return leg.amount >= MIN_LEG_AMOUNT
    ? Result.ok(leg)
    : Result.err(
        new LegArgumentError({
          arg,
          message: `--leg ${arg} asks for ${leg.amount} USDC subunits on ${chain.label}, under the ${MIN_LEG_AMOUNT} RayRouter takes for a Leg. The Receiving address holds ${balance} there`,
        }),
      );
}

export function legStatus({ stage }: Pick<LegProgress, "stage">): LegStatus {
  switch (stage) {
    case "minted":
      return "Arrived";
    case "failed":
      return "Failed";
    case "sending":
    case "attested":
    case "delivered":
    case "burned":
    case "burnAttested":
      return "Sending";
    default: {
      const unreachable: never = stage;
      return unreachable;
    }
  }
}

export function withdrawalStatus(
  legs: ReadonlyArray<Pick<LegProgress, "stage">>,
): WithdrawalStatus {
  const statuses = legs.map(legStatus);
  if (statuses.includes("Sending")) {
    return "In progress";
  }
  if (statuses.every((status) => status === "Arrived")) {
    return "Done";
  }
  return statuses.every((status) => status === "Failed") ? "Failed" : "Partly done";
}
