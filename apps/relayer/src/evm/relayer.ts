import { RAY_FACTORY } from "@rayprotocol/core/ray-factory";
import { Result, TaggedError } from "better-result";
import {
  BaseError,
  ContractFunctionRevertedError,
  createPublicClient,
  createWalletClient,
  erc20Abi,
  http,
  isAddressEqual,
  parseAbi,
  parseEventLogs,
  parseGwei,
} from "viem";
import type { Address, Chain, Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { estimateMaxPriorityFeePerGas } from "viem/actions";
import { arbitrumSepolia, arcTestnet, baseSepolia } from "viem/chains";
import type { AttestedMessage } from "../cctp/iris.ts";
import { EVM_MESSAGE_TRANSMITTER } from "../testnet.ts";
import type { EvmTestnet, EvmTestnetName } from "../testnet.ts";

export type LegOutcome =
  | { readonly status: "burned"; readonly amount: bigint; readonly maxFee: bigint }
  | { readonly status: "failed"; readonly amount: bigint; readonly balance: bigint };

export type Redelivery =
  | { readonly status: "open" }
  | { readonly status: "refused"; readonly reason: string };

export type EvmChain = {
  readonly testnet: EvmTestnet;
  readonly relayer: Address;
  readonly hasRayFactory: () => Promise<Result<boolean, EvmRpcError>>;
  readonly usdcBalance: (holder: Address) => Promise<Result<bigint, EvmRpcError>>;
  readonly isDelivered: (attested: AttestedMessage) => Promise<Result<boolean, EvmRpcError>>;
  readonly deliver: (attested: AttestedMessage) => Promise<Result<Hex, EvmRpcError>>;
  readonly redelivery: (attested: AttestedMessage) => Promise<Result<Redelivery, EvmRpcError>>;
  readonly legOutcome: (
    hash: Hex,
    receivingAddress: Address,
  ) => Promise<Result<LegOutcome, EvmRpcError | DeliveryRevertedError | LegEventMissingError>>;
};

export class EvmRpcError extends TaggedError("EvmRpcError")<{
  chain: EvmTestnetName;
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

const ARC_MIN_MAX_FEE_PER_GAS = parseGwei("20");

const arcWithFeeFloor: Chain = {
  ...arcTestnet,
  fees: {
    estimateFeesPerGas: async ({ block, client, multiply, type }) => {
      if (type !== "eip1559" || typeof block.baseFeePerGas !== "bigint") {
        return null;
      }
      const maxPriorityFeePerGas = await estimateMaxPriorityFeePerGas(client, {
        chain: arcTestnet,
      });
      const estimate = multiply(block.baseFeePerGas) + maxPriorityFeePerGas;
      return {
        maxFeePerGas: estimate > ARC_MIN_MAX_FEE_PER_GAS ? estimate : ARC_MIN_MAX_FEE_PER_GAS,
        maxPriorityFeePerGas,
      };
    },
  },
};

const VIEM_CHAINS: Readonly<Record<EvmTestnetName, Chain>> = {
  "base-sepolia": baseSepolia,
  "arbitrum-sepolia": arbitrumSepolia,
  "arc-testnet": arcWithFeeFloor,
};

export function evmRelayer(testnet: EvmTestnet, privateKey: Hex, rpcUrl: string): EvmChain {
  const chain = VIEM_CHAINS[testnet.name];
  const transport = http(rpcUrl);
  const account = privateKeyToAccount(privateKey);
  const reader = createPublicClient({ chain, transport });
  const writer = createWalletClient({ account, chain, transport });
  const call = <T>(operation: string, run: () => Promise<T>) => rpcCall(testnet, operation, run);

  return {
    testnet,
    relayer: account.address,
    hasRayFactory: async () =>
      (await call("getCode", () => reader.getCode({ address: RAY_FACTORY }))).map(
        (code) => code !== undefined && code !== "0x",
      ),
    usdcBalance: (holder) =>
      call("balanceOf", () =>
        reader.readContract({
          address: testnet.usdc,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [holder],
        }),
      ),
    isDelivered: async ({ header }) =>
      (
        await call("usedNonces", () =>
          reader.readContract({
            address: EVM_MESSAGE_TRANSMITTER,
            abi: messageTransmitterAbi,
            functionName: "usedNonces",
            args: [header.nonce],
          }),
        )
      ).map((used) => used !== 0n),
    deliver: ({ message, attestation }) =>
      call("receiveMessage", () =>
        writer.writeContract({
          address: EVM_MESSAGE_TRANSMITTER,
          abi: messageTransmitterAbi,
          functionName: "receiveMessage",
          args: [message, attestation],
        }),
      ),
    redelivery: async ({ message, attestation }) => {
      const simulated = await Result.tryPromise(() =>
        reader.simulateContract({
          account,
          address: EVM_MESSAGE_TRANSMITTER,
          abi: messageTransmitterAbi,
          functionName: "receiveMessage",
          args: [message, attestation],
        }),
      );
      if (simulated.isOk()) {
        return Result.ok<Redelivery>({ status: "open" });
      }
      const { cause } = simulated.error;
      const reverted =
        cause instanceof BaseError
          ? cause.walk((error) => error instanceof ContractFunctionRevertedError)
          : null;
      return reverted instanceof ContractFunctionRevertedError
        ? Result.ok<Redelivery>({
            status: "refused",
            reason: reverted.reason ?? reverted.shortMessage,
          })
        : Result.err(rpcError(testnet, "simulate receiveMessage", cause));
    },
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
              message: `receiveMessage ${hash} on ${testnet.label} reverted, so the message is still open. Run again to deliver it again`,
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
              message: `receiveMessage ${hash} on ${testnet.label} logged ${events.length} Leg events from ${receivingAddress}, not one. Check ${testnet.explorerTx}${hash}`,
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

function rpcCall<T>(
  testnet: EvmTestnet,
  operation: string,
  run: () => Promise<T>,
): Promise<Result<T, EvmRpcError>> {
  return Result.tryPromise({ try: run, catch: (cause) => rpcError(testnet, operation, cause) });
}

function rpcError(testnet: EvmTestnet, operation: string, cause: unknown): EvmRpcError {
  return new EvmRpcError({
    chain: testnet.name,
    operation,
    message: `${testnet.label} ${operation} failed: ${cause instanceof Error ? cause.message.split("\n")[0] : String(cause)}. Check the RPC and gas, then run again`,
    cause,
  });
}
