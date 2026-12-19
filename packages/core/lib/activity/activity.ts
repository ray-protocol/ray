import { paymentScans, payments } from "@rayprotocol/db/schema";
import { Result } from "better-result";
import { and, between, desc, eq, sql } from "drizzle-orm";
import type { Address, Hex } from "viem";
import { EVM_TESTNETS, explorerTransaction } from "../chains.ts";
import type { EvmChainName, EvmTestnet } from "../chains.ts";
import { query } from "../database.ts";
import type { Database, DatabaseError } from "../database.ts";
import type { EvmRpcError } from "../withdrawals/ports.ts";
import { rangesToRead } from "./ranges.ts";
import type { BlockRange } from "./ranges.ts";

export const PAYMENTS_SHOWN = 100;

const ROWS_PER_INSERT = 10;

export type UsdcTransfer = {
  readonly transactionHash: Hex;
  readonly logIndex: number;
  readonly payer: Address;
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

export type ChainBalance =
  | { readonly status: "read"; readonly chain: EvmChainName; readonly balance: string }
  | { readonly status: "unread"; readonly chain: EvmChainName; readonly message: string };

export type ChainActivity =
  | {
      readonly status: "read";
      readonly chain: EvmChainName;
      readonly balance: string;
      readonly caughtUp: boolean;
    }
  | { readonly status: "unread"; readonly chain: EvmChainName; readonly message: string };

export type ReceivedPayment = {
  readonly chain: EvmChainName;
  readonly transactionHash: string;
  readonly logIndex: number;
  readonly payer: string;
  readonly amount: string;
  readonly paidAt: number;
  readonly explorer: string;
};

export type WalletActivity = {
  readonly chains: ReadonlyArray<ChainActivity>;
  readonly payments: ReadonlyArray<ReceivedPayment>;
  readonly more: boolean;
};

export type ActivityServiceDeps = {
  readonly db: Database;
  readonly readers: UsdcReaders;
};

export type ActivityService = ReturnType<typeof createActivityService>;

const unread = (chain: EvmTestnet) => ({
  status: "unread" as const,
  chain: chain.slug,
  message: `${chain.name} didn’t answer Ray.`,
});

function scannedTo(
  db: Database,
  chain: EvmChainName,
  address: Address,
): Promise<Result<number | undefined, DatabaseError>> {
  return query("read how far Ray has read the chain", async () => {
    const [row] = await db
      .select({ scannedTo: paymentScans.scannedTo })
      .from(paymentScans)
      .where(and(eq(paymentScans.chain, chain), eq(paymentScans.receivingAddress, address)));
    return row?.scannedTo;
  });
}

function chunks<T>(items: ReadonlyArray<T>, size: number): ReadonlyArray<ReadonlyArray<T>> {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}

function store(
  db: Database,
  chain: EvmChainName,
  address: Address,
  read: BlockRange,
  transfers: ReadonlyArray<UsdcTransfer>,
): Promise<Result<void, DatabaseError>> {
  return query("save the payments", async () => {
    await db
      .delete(payments)
      .where(
        and(
          eq(payments.chain, chain),
          eq(payments.receivingAddress, address),
          between(payments.blockNumber, read.fromBlock, read.toBlock),
        ),
      );
    const rows = transfers.map((transfer) => ({
      chain,
      receivingAddress: address,
      transactionHash: transfer.transactionHash,
      logIndex: transfer.logIndex,
      payer: transfer.payer,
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
    await db
      .insert(paymentScans)
      .values({ chain, receivingAddress: address, scannedTo: read.toBlock })
      .onConflictDoUpdate({
        target: [paymentScans.chain, paymentScans.receivingAddress],
        set: { scannedTo: sql`max(${paymentScans.scannedTo}, excluded.scanned_to)` },
      });
  });
}

async function readChain(
  db: Database,
  reader: UsdcReader,
  address: Address,
): Promise<Result<ChainActivity, DatabaseError>> {
  const { chain } = reader;
  const [head, balance, scanned] = await Promise.all([
    reader.head(),
    reader.balanceOf(address),
    scannedTo(db, chain.slug, address),
  ]);
  if (scanned.isErr()) {
    return Result.err(scanned.error);
  }
  if (head.isErr() || balance.isErr()) {
    return Result.ok(unread(chain));
  }
  const ranges = rangesToRead({
    firstBlock: chain.paymentsFromBlock,
    scannedTo: scanned.value,
    head: head.value,
    maxBlockRange: reader.maxBlockRange,
    maxRanges: reader.maxRangesPerRead,
  });
  const read = { status: "read" as const, chain: chain.slug, balance: String(balance.value) };
  const [first] = ranges;
  if (first === undefined) {
    return Result.ok({ ...read, caughtUp: true });
  }
  const results = await Promise.all(ranges.map((range) => reader.transfersTo(address, range)));
  const failed = results.findIndex((result) => result.isErr());
  const done = failed === -1 ? results.length : failed;
  const last = ranges[done - 1];
  if (last === undefined) {
    return Result.ok(unread(chain));
  }
  const transfers = results.slice(0, done).flatMap((result) => (result.isOk() ? result.value : []));
  const stored = await store(
    db,
    chain.slug,
    address,
    { fromBlock: first.fromBlock, toBlock: last.toBlock },
    transfers,
  );
  return stored.map(() => ({ ...read, caughtUp: last.toBlock >= head.value }));
}

function storedPayments(
  db: Database,
  address: Address,
): Promise<Result<ReadonlyArray<ReceivedPayment>, DatabaseError>> {
  return query("list the payments", async () => {
    const rows = await db
      .select()
      .from(payments)
      .where(eq(payments.receivingAddress, address))
      .orderBy(desc(payments.paidAt), desc(payments.blockNumber), desc(payments.logIndex))
      .limit(PAYMENTS_SHOWN + 1);
    return rows.flatMap((row) => {
      const chain = EVM_TESTNETS.find((testnet) => testnet.slug === row.chain);
      return chain === undefined
        ? []
        : [
            {
              chain: chain.slug,
              transactionHash: row.transactionHash,
              logIndex: row.logIndex,
              payer: row.payer,
              amount: row.amount,
              paidAt: row.paidAt,
              explorer: explorerTransaction(chain, row.transactionHash),
            },
          ];
    });
  });
}

export function createActivityService({ db, readers }: ActivityServiceDeps) {
  const readerList = EVM_TESTNETS.map((chain) => readers[chain.slug]);
  return {
    balances: (address: Address): Promise<ReadonlyArray<ChainBalance>> =>
      Promise.all(
        readerList.map(async (reader) =>
          (await reader.balanceOf(address)).match({
            ok: (balance): ChainBalance => ({
              status: "read",
              chain: reader.chain.slug,
              balance: String(balance),
            }),
            err: (): ChainBalance => unread(reader.chain),
          }),
        ),
      ),

    activity: async (address: Address): Promise<Result<WalletActivity, DatabaseError>> => {
      const chains = Result.all(
        await Promise.all(readerList.map((reader) => readChain(db, reader, address))),
      );
      if (chains.isErr()) {
        return Result.err(chains.error);
      }
      return (await storedPayments(db, address)).map((stored) => ({
        chains: chains.value,
        payments: stored.slice(0, PAYMENTS_SHOWN),
        more: stored.length > PAYMENTS_SHOWN,
      }));
    },
  };
}
