import { STELLAR_TESTNET } from "@rayprotocol/core/chains";
import type {
  LandedTransaction,
  SettlementScheme,
  StellarLedger,
} from "@rayprotocol/core/payments";
import { StellarRpcError } from "@rayprotocol/core/withdrawals";
import { rpc } from "@stellar/stellar-sdk";
import { createEd25519Signer } from "@x402/stellar";
import { ExactStellarScheme } from "@x402/stellar/exact/facilitator";
import { Result } from "better-result";
import { StellarKeyError } from "./client.ts";
import { call } from "./rpc.ts";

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
): Promise<Result<LandedTransaction, StellarRpcError>> {
  const found = await call(
    "getTransaction",
    () => server.getTransaction(hash),
    `The Facilitator settled ${hash}, so read it again`,
  );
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
