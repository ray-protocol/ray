import { Result, TaggedError } from "better-result";
import {
  createPublicClient,
  createWalletClient,
  erc20Abi,
  http,
  isAddressEqual,
  parseAbi,
  parseEventLogs,
} from "viem";
import type { Address, Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia as baseSepoliaChain } from "viem/chains";
import type { AttestedMessage } from "./iris.ts";
import { BASE_SEPOLIA } from "./testnet.ts";

export type LegOutcome =
  | { readonly status: "burned"; readonly amount: bigint; readonly maxFee: bigint }
  | { readonly status: "failed"; readonly amount: bigint; readonly balance: bigint };

export type EvmChain = {
  readonly relayer: Address;
  readonly usdcBalance: (holder: Address) => Promise<Result<bigint, EvmRpcError>>;
  readonly isDelivered: (attested: AttestedMessage) => Promise<Result<boolean, EvmRpcError>>;
  readonly deliver: (attested: AttestedMessage) => Promise<Result<Hex, EvmRpcError>>;
  readonly legOutcome: (
    hash: Hex,
    receivingAddress: Address,
  ) => Promise<Result<LegOutcome, EvmRpcError | DeliveryRevertedError | LegEventMissingError>>;
};

export class EvmRpcError extends TaggedError("EvmRpcError")<{
  operation: string;
  message: string;
  cause: unknown;
}> {}

export class DeliveryRevertedError extends TaggedError("DeliveryRevertedError")<{
  hash: Hex;
  message: string;
}> {}

export class LegEventMissingError extends TaggedError("LegEventMissingError")<{
  hash: Hex;
  receivingAddress: Address;
  events: number;
  message: string;
}> {}

const messageTransmitterAbi = parseAbi([
  "function receiveMessage(bytes message, bytes attestation) returns (bool)",
  "function usedNonces(bytes32 nonce) view returns (uint256)",
]);

const rayAccountAbi = parseAbi([
  "event LegBurned(uint256 amount, uint256 maxFee, bytes recipient)",
  "event LegFailed(uint256 amount, uint256 balance)",
]);

export function baseSepoliaRelayer(
  privateKey: Hex,
  rpcUrl: string = BASE_SEPOLIA.rpcUrl,
): EvmChain {
  const transport = http(rpcUrl);
  const account = privateKeyToAccount(privateKey);
  const reader = createPublicClient({ chain: baseSepoliaChain, transport });
  const writer = createWalletClient({ account, chain: baseSepoliaChain, transport });

  return {
    relayer: account.address,
    usdcBalance: (holder) =>
      call("balanceOf", () =>
        reader.readContract({
          address: BASE_SEPOLIA.usdc,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [holder],
        }),
      ),
    isDelivered: async ({ header }) =>
      (
        await call("usedNonces", () =>
          reader.readContract({
            address: BASE_SEPOLIA.messageTransmitter,
            abi: messageTransmitterAbi,
            functionName: "usedNonces",
            args: [header.nonce],
          }),
        )
      ).map((used) => used !== 0n),
    deliver: ({ message, attestation }) =>
      call("receiveMessage", () =>
        writer.writeContract({
          address: BASE_SEPOLIA.messageTransmitter,
          abi: messageTransmitterAbi,
          functionName: "receiveMessage",
          args: [message, attestation],
        }),
      ),
    legOutcome: async (hash, receivingAddress) =>
      (
        await call("waitForTransactionReceipt", () => reader.waitForTransactionReceipt({ hash }))
      ).andThen((receipt) => {
        const events = parseEventLogs({ abi: rayAccountAbi, logs: receipt.logs }).filter((log) =>
          isAddressEqual(log.address, receivingAddress),
        );
        if (receipt.status !== "success") {
          return Result.err(
            new DeliveryRevertedError({
              hash,
              message: `receiveMessage ${hash} reverted, so the message is still open. Run again to deliver it again`,
            }),
          );
        }
        const [event] = events;
        if (event === undefined || events.length !== 1) {
          return Result.err(
            new LegEventMissingError({
              hash,
              receivingAddress,
              events: events.length,
              message: `receiveMessage ${hash} logged ${events.length} Leg events from ${receivingAddress}, not one. Check the transaction on Basescan`,
            }),
          );
        }
        return Result.ok<LegOutcome>(
          event.eventName === "LegBurned"
            ? { status: "burned", amount: event.args.amount, maxFee: event.args.maxFee }
            : { status: "failed", amount: event.args.amount, balance: event.args.balance },
        );
      }),
  };
}

function call<T>(operation: string, run: () => Promise<T>): Promise<Result<T, EvmRpcError>> {
  return Result.tryPromise({
    try: run,
    catch: (cause) =>
      new EvmRpcError({
        operation,
        message: `Base Sepolia ${operation} failed: ${cause instanceof Error ? cause.message.split("\n")[0] : String(cause)}. Check the RPC and gas, then run again`,
        cause,
      }),
  });
}
