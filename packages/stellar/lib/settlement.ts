import { STELLAR_TESTNET } from "@rayprotocol/core/chains";
import type { SettlementScheme, StellarLedger } from "@rayprotocol/core/payments";
import { StellarRpcError } from "@rayprotocol/core/withdrawals";
import { rpc } from "@stellar/stellar-sdk";
import { createEd25519Signer } from "@x402/stellar";
import { ExactStellarScheme } from "@x402/stellar/exact/facilitator";
import { Result } from "better-result";
import { StellarKeyError } from "./client.ts";

export const MAX_SETTLEMENT_FEE_STROOPS = 100_000_000;

export type StellarSettlementOptions = {
  readonly feeSourceSecret: string;
  readonly rpcUrl?: string;
};

export type StellarSettlement = {
  readonly scheme: SettlementScheme;
  readonly ledger: StellarLedger;
};

export type LandedLookup = Pick<rpc.Server, "getTransaction">;

export function createStellarSettlement(
  { feeSourceSecret, rpcUrl = STELLAR_TESTNET.rpcUrl }: StellarSettlementOptions,
  server: LandedLookup = new rpc.Server(rpcUrl),
): Result<StellarSettlement, StellarKeyError> {
  return Result.try({
    try: () => createEd25519Signer(feeSourceSecret, STELLAR_TESTNET.network),
    catch: (cause) => new StellarKeyError({ name: "FACILITATOR_STELLAR_SECRET", cause }),
  }).map((signer) => ({
    scheme: {
      network: STELLAR_TESTNET.network,
      scheme: new ExactStellarScheme([signer], {
        rpcConfig: { url: rpcUrl },
        maxTransactionFeeStroops: MAX_SETTLEMENT_FEE_STROOPS,
      }),
    },
    ledger: { landed: (hash) => landed(server, hash) },
  }));
}

async function landed(
  server: LandedLookup,
  hash: string,
): Promise<Result<{ readonly ledger: number; readonly paidAt: number }, StellarRpcError>> {
  const found = await Result.tryPromise({
    try: () => server.getTransaction(hash),
    catch: (cause) =>
      new StellarRpcError({
        operation: "getTransaction",
        message: `Stellar RPC getTransaction failed for ${hash}: ${cause instanceof Error ? cause.message : String(cause)}`,
        cause,
      }),
  });
  return found.andThen((transaction) =>
    transaction.status === rpc.Api.GetTransactionStatus.SUCCESS
      ? Result.ok({ ledger: transaction.ledger, paidAt: transaction.createdAt * 1000 })
      : Result.err(
          new StellarRpcError({
            operation: "getTransaction",
            message: `Stellar RPC answered ${transaction.status} for ${hash}, which the Facilitator settled`,
            cause: transaction,
          }),
        ),
  );
}
