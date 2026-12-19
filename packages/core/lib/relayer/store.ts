import { withdrawals } from "@rayprotocol/db/schema";
import { Result } from "better-result";
import { and, count, desc, eq, gt, sql } from "drizzle-orm";
import { query } from "../database.ts";
import type { Database, DatabaseError } from "../database.ts";
import type { SignedProgress, SubmittedProgress } from "../withdrawals/withdrawals.ts";
import { StoredWithdrawalError } from "./errors.ts";
import type { StoredWithdrawal } from "./views.ts";

export const DAY_MS = 24 * 60 * 60 * 1000;

type Row = typeof withdrawals.$inferSelect;

export type Stored = StoredWithdrawal & { readonly attempts: number };

const isProgress = (value: unknown): value is SignedProgress | SubmittedProgress =>
  typeof value === "object" &&
  value !== null &&
  "stage" in value &&
  (value.stage === "signed" || value.stage === "submitted") &&
  "legs" in value &&
  Array.isArray(value.legs) &&
  "withdrawal" in value;

function readProgress(text: string): SignedProgress | SubmittedProgress | undefined {
  return Result.try(() => {
    const parsed: unknown = JSON.parse(text);
    return isProgress(parsed) ? parsed : undefined;
  }).unwrapOr(undefined);
}

function stored(row: Row): Result<Stored, StoredWithdrawalError> {
  const progress = readProgress(row.progress);
  return progress === undefined
    ? Result.err(new StoredWithdrawalError({ id: row.id }))
    : Result.ok({
        id: row.id,
        createdAt: row.createdAt,
        progress,
        attempts: row.attempts,
        stopped: row.stopped ?? undefined,
        rejected: row.rejected ?? undefined,
      });
}

export function createWithdrawalStore(db: Database) {
  return {
    countSince: async (
      owner: string,
      index: number,
      since: number,
    ): Promise<Result<number, DatabaseError>> =>
      (
        await query("count the Withdrawals of the last day", () =>
          db
            .select({ total: count() })
            .from(withdrawals)
            .where(
              and(
                eq(withdrawals.owner, owner),
                eq(withdrawals.walletIndex, index),
                gt(withdrawals.createdAt, since),
              ),
            ),
        )
      ).map(([row]) => row?.total ?? 0),

    insertWithin: async (
      limit: number,
      since: number,
      row: Readonly<{
        id: string;
        owner: string;
        index: number;
        createdAt: number;
        progress: SignedProgress;
      }>,
    ): Promise<Result<void, DatabaseError>> => {
      const recent = sql`(SELECT count(*) FROM ${withdrawals} WHERE owner = ${row.owner} AND wallet_index = ${row.index} AND created_at > ${since})`;
      return (
        await query("save the Withdrawal", () =>
          db.values<[string]>(
            sql`INSERT INTO ${withdrawals} (id, owner, wallet_index, created_at, progress, attempts) SELECT ${row.id}, ${row.owner}, ${row.index}, ${row.createdAt}, ${JSON.stringify(row.progress)}, 0 WHERE ${recent} < ${limit} ON CONFLICT (id) DO NOTHING RETURNING id`,
          ),
        )
      ).map(() => undefined);
    },

    find: async (
      id: string,
    ): Promise<Result<Stored | undefined, DatabaseError | StoredWithdrawalError>> => {
      const rows = await query("read the Withdrawal", () =>
        db.select().from(withdrawals).where(eq(withdrawals.id, id)).limit(1),
      );
      return rows.andThen(([row]) => (row === undefined ? Result.ok(undefined) : stored(row)));
    },

    recent: async (
      owner: string,
      index: number,
      limit: number,
    ): Promise<Result<ReadonlyArray<Stored>, DatabaseError | StoredWithdrawalError>> => {
      const rows = await query("list the Withdrawals", () =>
        db
          .select()
          .from(withdrawals)
          .where(and(eq(withdrawals.owner, owner), eq(withdrawals.walletIndex, index)))
          .orderBy(desc(withdrawals.createdAt), desc(withdrawals.id))
          .limit(limit),
      );
      return rows.andThen((found) => Result.all(found.map(stored)));
    },

    save: async (
      id: string,
      change: Readonly<{
        progress: SignedProgress | SubmittedProgress;
        attempts: number;
        stopped: string | undefined;
        rejected: string | undefined;
      }>,
    ): Promise<Result<void, DatabaseError>> =>
      (
        await query("save the Withdrawal's progress", () =>
          db
            .update(withdrawals)
            .set({
              progress: JSON.stringify(change.progress),
              attempts: change.attempts,
              stopped: change.stopped ?? null,
              rejected: change.rejected ?? null,
            })
            .where(eq(withdrawals.id, id)),
        )
      ).map(() => undefined),
  };
}
