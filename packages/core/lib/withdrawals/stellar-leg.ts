import { Result, TaggedError } from "better-result";
import { STELLAR_TESTNET } from "../chains.ts";
import type { StellarLegFailureReason, StellarLegProgress } from "./plan.ts";
import type { ContractEvent } from "./ports.ts";

export class StellarLegEventMissingError extends TaggedError("StellarLegEventMissingError")<{
  hash: string;
  owner: string;
  index: number;
  message: string;
}> {
  constructor(args: Readonly<{ hash: string; owner: string; index: number }>) {
    super({
      ...args,
      message: `Stellar transaction ${args.hash} has no stellar_leg_sent or stellar_leg_failed event from RayController for ${args.owner} #${args.index}, so Ray can't tell whether the Stellar Leg landed. Look the transaction up on an explorer.`,
    });
  }
}

const REASONS: ReadonlySet<string> = new Set<StellarLegFailureReason>([
  "BelowMinimum",
  "AboveBalance",
  "TransferFailed",
]);

const isReason = (value: unknown): value is StellarLegFailureReason =>
  typeof value === "string" && REASONS.has(value);

type SentData = { readonly amount: bigint };

type FailedData = SentData & { readonly balance: bigint; readonly reason: unknown };

const isSent = (data: unknown): data is SentData =>
  typeof data === "object" && data !== null && "amount" in data && typeof data.amount === "bigint";

const isFailed = (data: unknown): data is FailedData =>
  isSent(data) && "balance" in data && typeof data.balance === "bigint" && "reason" in data;

const reasonOf = (value: unknown): StellarLegFailureReason | undefined => {
  const reason: unknown = Array.isArray(value) && value.length === 1 ? value.at(0) : undefined;
  return isReason(reason) ? reason : undefined;
};

type Leg = Readonly<{ hash: string; owner: string; index: number; leg: StellarLegProgress }>;

const isLegEvent =
  (name: string, owner: string, index: number) =>
  ({ contract, topics }: ContractEvent): boolean =>
    contract === STELLAR_TESTNET.rayController &&
    topics[0] === name &&
    topics[1] === owner &&
    topics[2] === index;

function outcomeOf(
  events: ReadonlyArray<ContractEvent>,
  { owner, index, leg }: Leg,
): StellarLegProgress | undefined {
  const sent = events.find(isLegEvent("stellar_leg_sent", owner, index))?.data;
  if (isSent(sent)) {
    return { ...leg, stage: "sent", amount: sent.amount.toString() };
  }
  const failed = events.find(isLegEvent("stellar_leg_failed", owner, index))?.data;
  if (!isFailed(failed)) {
    return undefined;
  }
  const reason = reasonOf(failed.reason);
  return reason === undefined
    ? undefined
    : {
        ...leg,
        stage: "failed",
        amount: failed.amount.toString(),
        failure: { reason, balance: failed.balance.toString() },
      };
}

export function stellarLegOutcome(
  events: ReadonlyArray<ContractEvent>,
  leg: Leg,
): Result<StellarLegProgress, StellarLegEventMissingError> {
  const outcome = outcomeOf(events, leg);
  return outcome === undefined
    ? Result.err(new StellarLegEventMissingError(leg))
    : Result.ok(outcome);
}
