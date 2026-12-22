import type { StellarUsdcReader } from "@rayprotocol/core/activity";
import { STELLAR_TESTNET } from "@rayprotocol/core/chains";
import { StellarRpcError } from "@rayprotocol/core/withdrawals";
import { Asset, rpc } from "@stellar/stellar-sdk";
import { Result } from "better-result";

export type StellarUsdcReaderOptions = { readonly rpcUrl?: string };

const USDC = new Asset("USDC", STELLAR_TESTNET.usdcIssuer);

export function createStellarUsdcReader({
  rpcUrl = STELLAR_TESTNET.rpcUrl,
}: StellarUsdcReaderOptions): StellarUsdcReader {
  return {
    chain: STELLAR_TESTNET,
    balance: async (holder) =>
      (
        await Result.tryPromise({
          try: () =>
            new rpc.Server(rpcUrl).getAssetBalance(holder, USDC, STELLAR_TESTNET.networkPassphrase),
          catch: (cause) =>
            new StellarRpcError({
              operation: "getLedgerEntries",
              message: `Stellar RPC couldn't read the USDC balance of ${holder}: ${cause instanceof Error ? cause.message : String(cause)}`,
              cause,
            }),
        })
      ).map((read) => BigInt(read.balanceEntry?.amount ?? 0)),
  };
}
