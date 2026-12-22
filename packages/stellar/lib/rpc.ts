import { STELLAR_TESTNET } from "@rayprotocol/core/chains";
import { StellarRpcError } from "@rayprotocol/core/withdrawals";
import { Asset } from "@stellar/stellar-sdk";
import { Result } from "better-result";

export const USDC = new Asset("USDC", STELLAR_TESTNET.usdcIssuer);

export const causeText = (cause: unknown): string =>
  cause instanceof Error ? cause.message : String(cause);

export function call<T>(
  operation: string,
  run: () => Promise<T>,
  hint = "A simulation failure means nothing was sent; a network failure is safe to retry",
): Promise<Result<T, StellarRpcError>> {
  return Result.tryPromise({
    try: run,
    catch: (cause) =>
      new StellarRpcError({
        operation,
        message: `Stellar RPC ${operation} failed: ${causeText(cause)}. ${hint}`,
        cause,
      }),
  });
}
