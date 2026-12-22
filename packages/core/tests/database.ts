import { readFileSync, readdirSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import type { SQLInputValue } from "node:sqlite";
import { migrationsDir } from "@rayprotocol/db/migrations";
import { drizzle } from "drizzle-orm/sqlite-proxy";

const isInput = (value: unknown): value is SQLInputValue =>
  value === null ||
  typeof value === "string" ||
  typeof value === "number" ||
  typeof value === "bigint" ||
  ArrayBuffer.isView(value);

const inputs = (params: ReadonlyArray<unknown>): Array<SQLInputValue> =>
  params.map((param) => (isInput(param) ? param : String(param)));

export type Seed = {
  readonly before: string;
  readonly statements: ReadonlyArray<string>;
};

export function testDatabase(seed?: Seed) {
  const sqlite = new DatabaseSync(":memory:");
  for (const file of readdirSync(migrationsDir)
    .filter((name) => name.endsWith(".sql"))
    .toSorted()) {
    if (seed !== undefined && file.startsWith(seed.before)) {
      seed.statements.forEach((statement) => sqlite.exec(statement));
    }
    sqlite.exec(readFileSync(`${migrationsDir}/${file}`, "utf8"));
  }
  return drizzle(async (query, params, method) => {
    const statement = sqlite.prepare(query);
    statement.setReturnArrays(true);
    if (method === "run") {
      statement.run(...inputs(params));
      return { rows: [] };
    }
    if (method === "get") {
      const row = statement.get(...inputs(params));
      return { rows: row === undefined ? [] : Object.values(row) };
    }
    return { rows: statement.all(...inputs(params)).map((row) => Object.values(row)) };
  });
}
