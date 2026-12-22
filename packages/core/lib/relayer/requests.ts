import { Result, TaggedError } from "better-result";
import { RAY_CHAINS, isRayChainName } from "../chains.ts";
import { usdcDecimalsOn } from "../usdc.ts";
import type { LegRequest } from "../withdrawals/plan.ts";
import type { WithdrawalRequest } from "../withdrawals/withdrawals.ts";

export class BadRequestError extends TaggedError("BadRequestError")<{ message: string }> {}

const bad = (message: string) => Result.err(new BadRequestError({ message }));

const SUBUNITS = /^\d+$/;

const CHAIN_NAMES = RAY_CHAINS.testnet.map((chain) => chain.slug).join(", ");

const isObject = (value: unknown): value is object =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function parseLeg(leg: unknown): Result<LegRequest, BadRequestError> {
  if (!isObject(leg) || !("chain" in leg) || typeof leg.chain !== "string") {
    return bad(`A Leg names one of Ray's chains: ${CHAIN_NAMES}.`);
  }
  const { chain } = leg;
  if (!isRayChainName(chain)) {
    return bad(`${chain} isn't a Ray chain. The chains are ${CHAIN_NAMES}.`);
  }
  const amount = "amount" in leg ? leg.amount : undefined;
  if (amount === undefined) {
    return Result.ok({ chain, amount: undefined });
  }
  return typeof amount === "string" && SUBUNITS.test(amount)
    ? Result.ok({ chain, amount: BigInt(amount) })
    : bad(
        `The amount of the Leg on ${chain} is a whole number of USDC subunits (${usdcDecimalsOn(chain)} decimals), as text.`,
      );
}

function parseLegs(legs: unknown): Result<ReadonlyArray<LegRequest>, BadRequestError> {
  if (legs === undefined) {
    return Result.ok([]);
  }
  if (!Array.isArray(legs)) {
    return bad("legs is a list of Legs.");
  }
  return Result.all(legs.map((leg: unknown) => parseLeg(leg))).andThen((parsed) =>
    new Set(parsed.map(({ chain }) => chain)).size === parsed.length
      ? Result.ok(parsed)
      : bad("A Withdrawal has one Leg per chain."),
  );
}

export function parseQuoteRequest(body: unknown): Result<WithdrawalRequest, BadRequestError> {
  if (!isObject(body)) {
    return bad("The request is a JSON object.");
  }
  const owner = "owner" in body ? body.owner : undefined;
  const index = "index" in body ? body.index : undefined;
  const recipient = "recipient" in body ? body.recipient : undefined;
  if (typeof owner !== "string") {
    return bad("owner is the Owner's Stellar G… address.");
  }
  if (typeof index !== "number" || !Number.isInteger(index)) {
    return bad("index is the Unified Wallet's number, a whole number.");
  }
  if (recipient !== undefined && typeof recipient !== "string") {
    return bad("recipient is a Stellar G…, C… or M… address.");
  }
  return parseLegs("legs" in body ? body.legs : undefined).map((legs) => ({
    owner,
    index,
    recipient: recipient ?? owner,
    legs,
  }));
}

export function parseSubmitRequest(body: unknown): Result<string, BadRequestError> {
  return isObject(body) &&
    "transaction" in body &&
    typeof body.transaction === "string" &&
    body.transaction !== ""
    ? Result.ok(body.transaction)
    : bad("transaction is the Owner's signed transaction, as base64 XDR.");
}
