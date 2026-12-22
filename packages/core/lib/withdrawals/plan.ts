import { Result, TaggedError } from "better-result";
import type { Address, Hex } from "viem";
import { EVM_TESTNETS, STELLAR_TESTNET, evmTestnet, isEvmChainName, rayChain } from "../chains.ts";
import type { EvmChainName, RayChain, RayChainName } from "../chains.ts";
import type { AttestedMessage } from "../cctp/message.ts";

export type LegRequest = {
  readonly chain: RayChainName;
  readonly amount: bigint | undefined;
};

export type EvmLegRequest = LegRequest & { readonly chain: EvmChainName };

export type StellarLegRequest = { readonly amount: bigint | undefined };

export type StellarLegQuote = {
  readonly amount: string;
  readonly balance?: string;
};

export type StellarLegFailureReason = "BelowMinimum" | "AboveBalance" | "TransferFailed";

export type StellarLegFailure = {
  readonly reason: StellarLegFailureReason;
  readonly balance: string;
};

export type StellarLegProgress =
  | (StellarLegQuote & { readonly stage: "sending" | "sent" })
  | (StellarLegQuote & { readonly stage: "failed"; readonly failure: StellarLegFailure });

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
  chain: RayChainName;
  amount: bigint;
  balance: bigint;
  message: string;
}> {}

export class NothingToWithdrawError extends TaggedError("NothingToWithdrawError")<{
  balances: string;
  message: string;
}> {}

export class MixedWithdrawalError extends TaggedError("MixedWithdrawalError")<{
  chains: ReadonlyArray<RayChainName>;
  message: string;
}> {
  constructor(args: Readonly<{ chains: ReadonlyArray<RayChainName> }>) {
    super({
      ...args,
      message:
        "A Withdrawal takes Stellar or the EVM chains, not both. Withdraw the Stellar USDC on its own.",
    });
  }
}

export const MIN_LEG_AMOUNT = 1_000_000n;

export const MIN_STELLAR_LEG_AMOUNT = 10_000_000n;

const MIN_LEG_AMOUNT_BY_KIND: Readonly<Record<RayChain["kind"], bigint>> = {
  evm: MIN_LEG_AMOUNT,
  stellar: MIN_STELLAR_LEG_AMOUNT,
};

export const minLegAmountOn = (chain: RayChainName): bigint =>
  MIN_LEG_AMOUNT_BY_KIND[rayChain(chain).kind];

export const allLegs = <Leg, StellarLeg>(
  legs: ReadonlyArray<Leg>,
  stellarLeg: StellarLeg | undefined,
): ReadonlyArray<Leg | StellarLeg> => (stellarLeg === undefined ? legs : [...legs, stellarLeg]);

export type SplitRequests =
  | { readonly kind: "evm"; readonly legs: ReadonlyArray<EvmLegRequest> }
  | { readonly kind: "stellar"; readonly leg: StellarLegRequest };

const isEvmRequest = (request: LegRequest): request is EvmLegRequest =>
  isEvmChainName(request.chain);

export function splitRequests(
  requests: ReadonlyArray<LegRequest>,
): Result<SplitRequests, MixedWithdrawalError> {
  const evm = requests.filter(isEvmRequest);
  const stellar = requests.find((request) => request.chain === STELLAR_TESTNET.slug);
  if (stellar === undefined) {
    return Result.ok({ kind: "evm", legs: evm });
  }
  return evm.length === 0
    ? Result.ok({ kind: "stellar", leg: { amount: stellar.amount } })
    : Result.err(new MixedWithdrawalError({ chains: requests.map(({ chain }) => chain) }));
}

export function planStellarLeg(
  balance: bigint,
  { amount }: StellarLegRequest,
): Result<StellarLegQuote, LegAmountError> {
  const asked = amount ?? balance;
  return asked >= MIN_STELLAR_LEG_AMOUNT
    ? Result.ok({ amount: asked.toString(), balance: balance.toString() })
    : Result.err(
        new LegAmountError({
          chain: STELLAR_TESTNET.slug,
          amount: asked,
          balance,
          message: `The Leg on ${STELLAR_TESTNET.name} asks for ${asked} USDC subunits, under the ${MIN_STELLAR_LEG_AMOUNT} RayController takes for a Leg. The Stellar Receiving address holds ${balance}`,
        }),
      );
}

export function planLegs(
  balances: Balances,
  requests: ReadonlyArray<EvmLegRequest>,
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
  { chain, amount }: EvmLegRequest,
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

export function stellarLegStatus({ stage }: Pick<StellarLegProgress, "stage">): LegStatus {
  switch (stage) {
    case "sent":
      return "Arrived";
    case "failed":
      return "Failed";
    case "sending":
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
  stellarLeg?: Pick<StellarLegProgress, "stage">,
): WithdrawalStatus {
  return withdrawalStatusOf(
    allLegs(
      legs.map(legStatus),
      stellarLeg === undefined ? undefined : stellarLegStatus(stellarLeg),
    ),
  );
}
