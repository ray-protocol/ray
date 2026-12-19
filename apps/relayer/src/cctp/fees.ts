import { Result, TaggedError } from "better-result";
import { IRIS_SANDBOX } from "../testnet.ts";

export class IrisFeeRequestError extends TaggedError("IrisFeeRequestError")<{
  sourceDomain: number;
  destinationDomain: number;
  message: string;
  cause: unknown;
}> {}

export class NoFastTransferTierError extends TaggedError("NoFastTransferTierError")<{
  sourceDomain: number;
  destinationDomain: number;
  answer: string;
  message: string;
}> {}

type FeeTier = { readonly finalityThreshold: number; readonly minimumFee: number };

const FAST_TRANSFER = 1000;
const TEN_THOUSANDTHS_PER_BPS = 10_000;
const PARTS_PER_TEN_THOUSANDTH_OF_A_BPS = 100_000_000n;
const MAX_FEE_PERCENT_OF_QUOTE = 120n;

export function maxFeeFor(amount: bigint, minimumFeeBps: number): bigint {
  const rate = BigInt(Math.round(minimumFeeBps * TEN_THOUSANDTHS_PER_BPS));
  const fee = ceilDiv(amount * rate, PARTS_PER_TEN_THOUSANDTH_OF_A_BPS);
  return ceilDiv(fee * MAX_FEE_PERCENT_OF_QUOTE, 100n);
}

export async function fastTransferFeeBps(
  fetch: (url: string) => Promise<Response>,
  sourceDomain: number,
  destinationDomain: number,
): Promise<Result<number, IrisFeeRequestError | NoFastTransferTierError>> {
  const tiers = await Result.tryPromise({
    try: async () => {
      const response = await fetch(
        `${IRIS_SANDBOX}/v2/burn/USDC/fees/${sourceDomain}/${destinationDomain}`,
      );
      const body: unknown = await response.json();
      return body;
    },
    catch: (cause) =>
      new IrisFeeRequestError({
        sourceDomain,
        destinationDomain,
        message: `Circle Iris didn't answer for the fee from domain ${sourceDomain} to ${destinationDomain}. Nothing was signed; run again`,
        cause,
      }),
  });
  return tiers.andThen((body) => {
    const fast = Array.isArray(body)
      ? body.filter(isFeeTier).find((tier) => tier.finalityThreshold === FAST_TRANSFER)
      : undefined;
    if (fast === undefined) {
      return Result.err(
        new NoFastTransferTierError({
          sourceDomain,
          destinationDomain,
          answer: JSON.stringify(body),
          message: `Circle Iris lists no Fast Transfer fee from domain ${sourceDomain} to ${destinationDomain}, so no max fee can be quoted. Nothing was signed`,
        }),
      );
    }
    return Result.ok(fast.minimumFee);
  });
}

function isFeeTier(value: unknown): value is FeeTier {
  return (
    typeof value === "object" &&
    value !== null &&
    "finalityThreshold" in value &&
    typeof value.finalityThreshold === "number" &&
    "minimumFee" in value &&
    typeof value.minimumFee === "number"
  );
}

function ceilDiv(a: bigint, b: bigint): bigint {
  return (a + b - 1n) / b;
}
