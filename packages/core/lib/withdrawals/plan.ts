import { Result, TaggedError } from "better-result";
import type { Address, Hex } from "viem";
import { EVM_TESTNETS, evmTestnet } from "../chains.ts";
import type { EvmChainName } from "../chains.ts";
import type { AttestedMessage } from "../cctp/message.ts";

export type LegRequest = {
  readonly chain: EvmChainName;
  readonly amount: bigint | undefined;
};

export type PlannedLeg = {
  readonly chain: EvmChainName;
  readonly domain: number;
  readonly amount: bigint;
  readonly balance: bigint;
};

export type LegQuote = {
  readonly chain: EvmChainName;
  readonly domain: number;
  readonly amount: string;
  readonly maxFee: string;
  readonly feeBps?: number;
  readonly balance?: string;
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

export type Balances = Readonly<Record<EvmChainName, bigint>>;

export class LegAmountError extends TaggedError("LegAmountError")<{
  chain: EvmChainName;
  amount: bigint;
  balance: bigint;
  message: string;
}> {}

export class NothingToWithdrawError extends TaggedError("NothingToWithdrawError")<{
  balances: string;
  message: string;
}> {}

export const MIN_LEG_AMOUNT = 1_000_000n;

export function planLegs(
  balances: Balances,
  requests: ReadonlyArray<LegRequest>,
): Result<ReadonlyArray<PlannedLeg>, LegAmountError | NothingToWithdrawError> {
  if (requests.length > 0) {
    return Result.all(requests.map((request) => plannedLeg(balances, request)));
  }
  const legs = EVM_TESTNETS.filter((chain) => balances[chain.slug] >= MIN_LEG_AMOUNT).map(
    (chain) => ({
      chain: chain.slug,
      domain: chain.cctpDomain,
      amount: balances[chain.slug],
      balance: balances[chain.slug],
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
  { chain, amount }: LegRequest,
): Result<PlannedLeg, LegAmountError> {
  const balance = balances[chain];
  const testnet = evmTestnet(chain);
  const leg = { chain, domain: testnet.cctpDomain, amount: amount ?? balance, balance };
  return leg.amount >= MIN_LEG_AMOUNT
    ? Result.ok(leg)
    : Result.err(
        new LegAmountError({
          chain,
          amount: leg.amount,
          balance,
          message: `The Leg on ${testnet.name} asks for ${leg.amount} USDC subunits, under the ${MIN_LEG_AMOUNT} RayRouter takes for a Leg. The Receiving address holds ${balance} there`,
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

export function withdrawalStatusOf(statuses: ReadonlyArray<LegStatus>): WithdrawalStatus {
  if (statuses.includes("Sending")) {
    return "In progress";
  }
  if (statuses.every((status) => status === "Arrived")) {
    return "Done";
  }
  return statuses.every((status) => status === "Failed") ? "Failed" : "Partly done";
}

export function withdrawalStatus(
  legs: ReadonlyArray<Pick<LegProgress, "stage">>,
): WithdrawalStatus {
  return withdrawalStatusOf(legs.map(legStatus));
}
