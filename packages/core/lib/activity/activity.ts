import { paymentScans, payments } from "@rayprotocol/db/schema";
import { Result } from "better-result";
import { and, desc, eq, inArray } from "drizzle-orm";
import type { Address, Hex } from "viem";
import { EVM_TESTNETS, explorerTransaction, isRayChainName, rayChain } from "../chains.ts";
import type { EvmChainName, EvmTestnet, RayChainName, STELLAR_TESTNET } from "../chains.ts";
import { query } from "../database.ts";
import type { Database, DatabaseError } from "../database.ts";
import { sumUsdc, usdcDecimalsOn } from "../usdc.ts";
import type { UsdcAmount } from "../usdc.ts";
import type { EvmRpcError, StellarRpcError } from "../withdrawals/ports.ts";
import { afterRead, rangesToRead } from "./ranges.ts";
import type { BlockRange, ScanState } from "./ranges.ts";

const PAYMENTS_SHOWN = 100;

const ROWS_PER_INSERT = 10;

export type UsdcTransfer = {
  readonly transactionHash: Hex;
  readonly logIndex: number;
  readonly sender: Address;
  readonly amount: bigint;
  readonly blockNumber: number;
  readonly paidAt: number;
};

export type UsdcReader = {
  readonly chain: EvmTestnet;
  readonly maxBlockRange: number;
  readonly maxRangesPerRead: number;
  readonly head: () => Promise<Result<number, EvmRpcError>>;
  readonly balanceOf: (holder: Address) => Promise<Result<bigint, EvmRpcError>>;
  readonly transfersTo: (
    holder: Address,
    range: BlockRange,
  ) => Promise<Result<ReadonlyArray<UsdcTransfer>, EvmRpcError>>;
};

export type UsdcReaders = Readonly<Record<EvmChainName, UsdcReader>>;

export type StellarUsdcReader = {
  readonly chain: typeof STELLAR_TESTNET;
  readonly balance: (holder: string) => Promise<Result<bigint, StellarRpcError>>;
};

export type WalletAddresses = {
  readonly receivingAddress: Address;
  readonly stellarReceivingAddress: string;
};

export type ChainBalance =
  | { readonly status: "read"; readonly chain: RayChainName; readonly balance: string }
  | { readonly status: "unread"; readonly chain: RayChainName };

export type PaymentScan = "done" | "behind" | "failed" | "saved";

export type ChainActivity = { readonly balance: ChainBalance; readonly scan: PaymentScan };

export type ReceivedPayment = {
  readonly chain: RayChainName;
  readonly transactionHash: string;
  readonly logIndex: number;
  readonly sender: string;
  readonly amount: string;
  readonly paidAt: number;
  readonly explorer: string;
};

export type WalletActivity = {
  readonly chains: ReadonlyArray<ChainActivity>;
  readonly total: UsdcAmount;
  readonly payments: ReadonlyArray<ReceivedPayment>;
  readonly more: boolean;
};

export type ActivityServiceDeps = {
  readonly db: Database;
  readonly readers: UsdcReaders;
  readonly stellar: StellarUsdcReader;
};

export type ActivityService = ReturnType<typeof createActivityService>;

type ScanKey = { readonly chain: EvmChainName; readonly receivingAddress: Address };

const chainBalance = (
  chain: { readonly slug: RayChainName },
  balance: Result<bigint, EvmRpcError | StellarRpcError>,
): ChainBalance =>
  balance.match({
    ok: (units): ChainBalance => ({ status: "read", chain: chain.slug, balance: String(units) }),
    err: (): ChainBalance => ({ status: "unread", chain: chain.slug }),
  });

const isBlockRange = (value: unknown): value is BlockRange =>
  typeof value === "object" &&
  value !== null &&
  "fromBlock" in value &&
  Number.isInteger(value.fromBlock) &&
  "toBlock" in value &&
  Number.isInteger(value.toBlock);

const blockRanges = (json: string): ReadonlyArray<BlockRange> =>
  Result.try((): ReadonlyArray<BlockRange> => {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.filter(isBlockRange) : [];
  }).unwrapOr([]);

function scanState(
  db: Database,
  key: ScanKey,
): Promise<Result<ScanState | undefined, DatabaseError>> {
  return query("read how far Ray has read the chain", async () => {
    const [row] = await db
      .select({ readTo: paymentScans.readTo, unread: paymentScans.unread })
      .from(paymentScans)
      .where(
        and(
          eq(paymentScans.chain, key.chain),
          eq(paymentScans.receivingAddress, key.receivingAddress),
        ),
      );
    return row === undefined ? undefined : { readTo: row.readTo, unread: blockRanges(row.unread) };
  });
}

function chunks<T>(items: ReadonlyArray<T>, size: number): ReadonlyArray<ReadonlyArray<T>> {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}

function store(
  db: Database,
  key: ScanKey,
  transfers: ReadonlyArray<UsdcTransfer>,
  next: ScanState,
): Promise<Result<void, DatabaseError>> {
  return query("save the payments", async () => {
    const rows = transfers.map((transfer) => ({
      ...key,
      transactionHash: transfer.transactionHash,
      logIndex: transfer.logIndex,
      sender: transfer.sender,
      amount: transfer.amount.toString(),
      blockNumber: transfer.blockNumber,
      paidAt: transfer.paidAt,
    }));
    await Promise.all(
      chunks(rows, ROWS_PER_INSERT).map((chunk) =>
        db
          .insert(payments)
          .values([...chunk])
          .onConflictDoNothing(),
      ),
    );
    const state = { readTo: next.readTo, unread: JSON.stringify(next.unread) };
    await db
      .insert(paymentScans)
      .values({ ...key, ...state })
      .onConflictDoUpdate({
        target: [paymentScans.chain, paymentScans.receivingAddress],
        set: state,
      });
  });
}

async function readChain(
  db: Database,
  reader: UsdcReader,
  receivingAddress: Address,
): Promise<Result<ChainActivity, DatabaseError>> {
  const { chain } = reader;
  const key = { chain: chain.slug, receivingAddress };
  const [head, balanceRead, state] = await Promise.all([
    reader.head(),
    reader.balanceOf(receivingAddress),
    scanState(db, key),
  ]);
  if (state.isErr()) {
    return Result.err(state.error);
  }
  const balance = chainBalance(chain, balanceRead);
  if (head.isErr()) {
    return Result.ok({ balance, scan: "failed" });
  }
  const ranges = rangesToRead(state.value, head.value, {
    firstBlock: chain.paymentsFromBlock,
    maxBlockRange: reader.maxBlockRange,
    maxRanges: reader.maxRangesPerRead,
  });
  const results = await Promise.all(
    ranges.map((range) => reader.transfersTo(receivingAddress, range)),
  );
  const read = ranges.filter((_, index) => results[index]?.isOk() === true);
  if (read.length === 0) {
    return Result.ok({ balance, scan: "failed" });
  }
  const transfers = results.flatMap((result) => (result.isOk() ? result.value : []));
  const next = afterRead(state.value, head.value, chain.paymentsFromBlock, read);
  const newestRead = results[0]?.isOk() === true;
  const scan: PaymentScan = !newestRead ? "failed" : next.unread.length > 0 ? "behind" : "done";
  return (await store(db, key, transfers, next)).map(() => ({ balance, scan }));
}

function storedPayments(
  db: Database,
  { receivingAddress, stellarReceivingAddress }: WalletAddresses,
): Promise<Result<ReadonlyArray<ReceivedPayment>, DatabaseError>> {
  return query("list the payments", async () => {
    const rows = await db
      .select()
      .from(payments)
      .where(inArray(payments.receivingAddress, [receivingAddress, stellarReceivingAddress]))
      .orderBy(desc(payments.paidAt), desc(payments.blockNumber), desc(payments.logIndex))
      .limit(PAYMENTS_SHOWN + 1);
    return rows.flatMap(({ chain, ...row }) =>
      isRayChainName(chain)
        ? [
            {
              chain,
              transactionHash: row.transactionHash,
              logIndex: row.logIndex,
              sender: row.sender,
              amount: row.amount,
              paidAt: row.paidAt,
              explorer: explorerTransaction(rayChain(chain), row.transactionHash),
            },
          ]
        : [],
    );
  });
}

const totalOf = (balances: ReadonlyArray<ChainBalance>): UsdcAmount =>
  sumUsdc(
    balances.flatMap((balance) =>
      balance.status === "read"
        ? [{ units: balance.balance, decimals: usdcDecimalsOn(balance.chain) }]
        : [],
    ),
  );

const stellarActivity = (balance: ChainBalance): ChainActivity => ({ balance, scan: "saved" });

export function createActivityService({ db, readers, stellar }: ActivityServiceDeps) {
  const readerList = EVM_TESTNETS.map((chain) => readers[chain.slug]);
  const stellarBalance = async (holder: string): Promise<ChainBalance> =>
    chainBalance(stellar.chain, await stellar.balance(holder));
  return {
    balances: (wallet: WalletAddresses): Promise<ReadonlyArray<ChainBalance>> =>
      Promise.all([
        ...readerList.map(async (reader) =>
          chainBalance(reader.chain, await reader.balanceOf(wallet.receivingAddress)),
        ),
        stellarBalance(wallet.stellarReceivingAddress),
      ]),

    activity: async (wallet: WalletAddresses): Promise<Result<WalletActivity, DatabaseError>> => {
      const [evm, onStellar] = await Promise.all([
        Promise.all(readerList.map((reader) => readChain(db, reader, wallet.receivingAddress))),
        stellarBalance(wallet.stellarReceivingAddress),
      ]);
      const chains = Result.all(evm).map((read) => [...read, stellarActivity(onStellar)]);
      if (chains.isErr()) {
        return Result.err(chains.error);
      }
      return (await storedPayments(db, wallet)).map((stored) => ({
        chains: chains.value,
        total: totalOf(chains.value.map((chain) => chain.balance)),
        payments: stored.slice(0, PAYMENTS_SHOWN),
        more: stored.length > PAYMENTS_SHOWN,
      }));
    },
  };
}
