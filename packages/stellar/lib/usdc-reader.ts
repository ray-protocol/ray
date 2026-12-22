import type { StellarUsdcReader } from "@rayprotocol/core/activity";
import { STELLAR_TESTNET } from "@rayprotocol/core/chains";
import { StellarRpcError } from "@rayprotocol/core/withdrawals";
import { rpc } from "@stellar/stellar-sdk";
import { Result } from "better-result";
import { USDC, call, causeText } from "./rpc.ts";

export type StellarUsdcReaderOptions = { readonly rpcUrl?: string };

export function createStellarUsdcReader({
  rpcUrl = STELLAR_TESTNET.rpcUrl,
}: StellarUsdcReaderOptions): StellarUsdcReader {
  const server = Result.try({
    try: () => new rpc.Server(rpcUrl),
    catch: (cause) =>
      new StellarRpcError({
        operation: "getAssetBalance",
        message: `Stellar's SDK refused the RPC URL ${rpcUrl}: ${causeText(cause)}`,
        cause,
      }),
  });
  return {
    chain: STELLAR_TESTNET,
    balance: async (holder) =>
      (
        await server.andThenAsync((stellar) =>
          call(
            "getAssetBalance",
            () => stellar.getAssetBalance(holder, USDC, STELLAR_TESTNET.networkPassphrase),
            `The USDC balance of ${holder} is unread`,
          ),
        )
      ).map((read) => BigInt(read.balanceEntry?.amount ?? 0)),
  };
}
