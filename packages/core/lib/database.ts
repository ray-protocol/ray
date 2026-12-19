import { Result, TaggedError } from "better-result";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";

export type Database = BaseSQLiteDatabase<"async", unknown>;

export class DatabaseError extends TaggedError("DatabaseError")<{
  operation: string;
  message: string;
  cause: unknown;
}> {
  constructor(args: Readonly<{ operation: string; cause: unknown }>) {
    super({
      ...args,
      message: `Ray's database failed to ${args.operation}. Nothing changed after the failure. Try again.`,
    });
  }
}

export function query<T>(
  operation: string,
  run: () => Promise<T>,
): Promise<Result<T, DatabaseError>> {
  return Result.tryPromise({
    try: run,
    catch: (cause) => new DatabaseError({ operation, cause }),
  });
}
