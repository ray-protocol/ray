import type { EvmTestnet } from "@rayprotocol/core/chains";
import { EvmRpcError } from "@rayprotocol/core/withdrawals";
import { Result } from "better-result";

export function rpcCall<T>(
  testnet: EvmTestnet,
  operation: string,
  run: () => Promise<T>,
): Promise<Result<T, EvmRpcError>> {
  return Result.tryPromise({ try: run, catch: (cause) => rpcError(testnet, operation, cause) });
}

export function rpcError(testnet: EvmTestnet, operation: string, cause: unknown): EvmRpcError {
  return new EvmRpcError({
    chain: testnet.slug,
    operation,
    message: `${testnet.name} ${operation} failed: ${cause instanceof Error ? cause.message.split("\n")[0] : String(cause)}. Check the RPC and gas, then run again`,
    cause,
  });
}
