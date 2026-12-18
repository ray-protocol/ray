import { Result, TaggedError } from "better-result";
import { IRIS_SANDBOX } from "./testnet.ts";

export class FastTransferFeeError extends TaggedError("FastTransferFeeError")<{
  sourceDomain: number;
  destinationDomain: number;
  message: string;
  cause: unknown;
}> {}

type FeeTier = { readonly finalityThreshold: number; readonly minimumFee: number };

const FAST_TRANSFER = 1000;
const HUNDREDTHS_OF_A_BPS = 1_000_000n;

export function maxFeeFor(amount: bigint, minimumFeeBps: number): bigint {
  const fee = ceilDiv(amount * BigInt(Math.round(minimumFeeBps * 100)), HUNDREDTHS_OF_A_BPS);
  return ceilDiv(fee * 6n, 5n);
}

export async function fastTransferFeeBps(
  fetch: (url: string) => Promise<Response>,
  sourceDomain: number,
  destinationDomain: number,
): Promise<Result<number, FastTransferFeeError>> {
  const failed = (cause: unknown) =>
    new FastTransferFeeError({
      sourceDomain,
      destinationDomain,
      message: `Circle Iris gave no Fast Transfer fee from domain ${sourceDomain} to ${destinationDomain}: ${String(cause)}`,
      cause,
    });
  const tiers = await Result.tryPromise({
    try: async () => {
      const response = await fetch(
        `${IRIS_SANDBOX}/v2/burn/USDC/fees/${sourceDomain}/${destinationDomain}`,
      );
      const body: unknown = await response.json();
      return body;
    },
    catch: failed,
  });
  return tiers.andThen((body) => {
    const fast = Array.isArray(body)
      ? body.filter(isFeeTier).find((tier) => tier.finalityThreshold === FAST_TRANSFER)
      : undefined;
    return fast === undefined
      ? Result.err(failed(JSON.stringify(body)))
      : Result.ok(fast.minimumFee);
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
