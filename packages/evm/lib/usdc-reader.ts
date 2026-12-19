import type { UsdcReader, UsdcTransfer } from "@rayprotocol/core/activity";
import { evmTestnet } from "@rayprotocol/core/chains";
import type { EvmChainName } from "@rayprotocol/core/chains";
import type { EvmRpcError } from "@rayprotocol/core/withdrawals";
import { Result, panic } from "better-result";
import { createPublicClient, erc20Abi, http, parseAbiItem } from "viem";
import type { Hex } from "viem";
import { rpcCall } from "./rpc.ts";
import { VIEM_CHAINS } from "./viem-chains.ts";

export type UsdcReaderOptions = {
  readonly chain: EvmChainName;
  readonly rpcUrl: string;
  readonly maxBlockRange: number;
  readonly maxRangesPerRead: number;
};

const RPC_TIMEOUT_MS = 10_000;

const TRANSFER = parseAbiItem(
  "event Transfer(address indexed from, address indexed to, uint256 value)",
);

type Timed = { readonly blockNumber: bigint; readonly blockTimestamp?: bigint | undefined };

const untimedBlocks = (logs: ReadonlyArray<Timed>): ReadonlyArray<bigint> => [
  ...new Set(logs.flatMap((log) => (log.blockTimestamp === undefined ? [log.blockNumber] : []))),
];

const missingTime = (log: Readonly<{ blockNumber: bigint }>): never =>
  panic(`Ray read block ${log.blockNumber} but has no time for it`);

export function createUsdcReader({
  chain,
  rpcUrl,
  maxBlockRange,
  maxRangesPerRead,
}: UsdcReaderOptions): UsdcReader {
  const testnet = evmTestnet(chain);
  const client = createPublicClient({
    chain: VIEM_CHAINS[chain],
    transport: http(rpcUrl, { batch: true, timeout: RPC_TIMEOUT_MS, retryCount: 1 }),
  });
  const call = <T>(operation: string, run: () => Promise<T>) => rpcCall(testnet, operation, run);

  const blockTimes = async (
    blocks: ReadonlyArray<bigint>,
  ): Promise<Result<ReadonlyMap<bigint, bigint>, EvmRpcError>> =>
    Result.all(
      await Promise.all(
        blocks.map(async (blockNumber) =>
          (await call("eth_getBlockByNumber", () => client.getBlock({ blockNumber }))).map(
            (block): readonly [bigint, bigint] => [blockNumber, block.timestamp],
          ),
        ),
      ),
    ).map((times) => new Map(times));

  return {
    chain: testnet,
    maxBlockRange,
    maxRangesPerRead,
    head: async () =>
      (await call("eth_blockNumber", () => client.getBlockNumber({ cacheTime: 0 }))).map(Number),
    balanceOf: (holder) =>
      call("balanceOf", () =>
        client.readContract({
          address: testnet.usdc,
          abi: erc20Abi,
          functionName: "balanceOf",
          args: [holder],
        }),
      ),
    transfersTo: async (holder, { fromBlock, toBlock }) => {
      const logs = await call("eth_getLogs", () =>
        client.getLogs({
          address: testnet.usdc,
          event: TRANSFER,
          args: { to: holder },
          fromBlock: BigInt(fromBlock),
          toBlock: BigInt(toBlock),
          strict: true,
        }),
      );
      return logs.andThenAsync(async (found) =>
        (await blockTimes(untimedBlocks(found))).map((timeOf) =>
          found.map((log): UsdcTransfer => ({
            transactionHash: log.transactionHash satisfies Hex,
            logIndex: log.logIndex,
            sender: log.args.from,
            amount: log.args.value,
            blockNumber: Number(log.blockNumber),
            paidAt:
              Number(log.blockTimestamp ?? timeOf.get(log.blockNumber) ?? missingTime(log)) * 1000,
          })),
        ),
      );
    },
  };
}
