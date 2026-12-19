import {
  CCTP_MESSAGE_TRANSMITTER,
  evmTestnet,
  explorerTransaction,
} from "@rayprotocol/core/chains";
import type { EvmChainName, EvmTestnet } from "@rayprotocol/core/chains";
import { RAY_FACTORY } from "@rayprotocol/core/ray-factory";
import {
  DeliveryRevertedError,
  EvmRpcError,
  LegEventMissingError,
} from "@rayprotocol/core/withdrawals";
import type { EvmChainClient, LegOutcome, Redelivery } from "@rayprotocol/core/withdrawals";
import { Result } from "better-result";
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
} from "viem";
import type { Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { privateKey } from "./private-key.ts";
import type { PrivateKeyError } from "./private-key.ts";
import { VIEM_CHAINS } from "./viem-chains.ts";

export type EvmChainClientOptions = {
  readonly chain: EvmChainName;
  readonly privateKey: string;
  readonly rpcUrl: string;
};

const messageTransmitterAbi = parseAbi([
  "function receiveMessage(bytes message, bytes attestation) returns (bool)",
  "function usedNonces(bytes32 nonce) view returns (uint256)",
]);

const rayAccountAbi = parseAbi([
  "event LegBurned(uint256 amount, uint256 maxFee, bytes recipient)",
  "event LegFailed(uint256 amount, uint256 balance)",
]);

export function createEvmChainClient(
  options: EvmChainClientOptions,
): Result<EvmChainClient, PrivateKeyError> {
  return privateKey("RELAYER_EVM_PRIVATE_KEY", options.privateKey).map((key) =>
    chainClient(evmTestnet(options.chain), key, options.rpcUrl),
  );
}

function chainClient(testnet: EvmTestnet, key: Hex, rpcUrl: string): EvmChainClient {
  const chain = VIEM_CHAINS[testnet.slug];
  const transport = http(rpcUrl);
  const account = privateKeyToAccount(key);
  const reader = createPublicClient({ chain, transport });
  const writer = createWalletClient({ account, chain, transport });
  const call = <T>(operation: string, run: () => Promise<T>) => rpcCall(testnet, operation, run);

  return {
    chain: testnet,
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
            address: CCTP_MESSAGE_TRANSMITTER,
            abi: messageTransmitterAbi,
            functionName: "usedNonces",
            args: [header.nonce],
          }),
        )
      ).map((used) => used !== 0n),
    deliver: ({ message, attestation }) =>
      call("receiveMessage", () =>
        writer.writeContract({
          address: CCTP_MESSAGE_TRANSMITTER,
          abi: messageTransmitterAbi,
          functionName: "receiveMessage",
          args: [message, attestation],
        }),
      ),
    redelivery: async ({ message, attestation }) => {
      const simulated = await Result.tryPromise(() =>
        reader.simulateContract({
          account,
          address: CCTP_MESSAGE_TRANSMITTER,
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
              message: `receiveMessage ${hash} on ${testnet.name} reverted, so the message is still open. Run again to deliver it again`,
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
              message: `receiveMessage ${hash} on ${testnet.name} logged ${events.length} Leg events from ${receivingAddress}, not one. Check ${explorerTransaction(testnet, hash)}`,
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
    chain: testnet.slug,
    operation,
    message: `${testnet.name} ${operation} failed: ${cause instanceof Error ? cause.message.split("\n")[0] : String(cause)}. Check the RPC and gas, then run again`,
    cause,
  });
}
