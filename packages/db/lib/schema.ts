import { UNIFIED_WALLETS_PER_OWNER } from "@rayprotocol/core/wallets";
import { sql } from "drizzle-orm";
import { check, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const apiKeys = sqliteTable("api_keys", {
  id: text("id").primaryKey(),
  hash: text("hash").notNull().unique(),
  hint: text("hint").notNull(),
  createdAt: integer("created_at").notNull(),
});

export const unifiedWallets = sqliteTable(
  "unified_wallets",
  {
    walletIndex: integer("wallet_index").primaryKey(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    check(
      "wallet_index_in_range",
      sql`${table.walletIndex} BETWEEN 0 AND ${sql.raw(String(UNIFIED_WALLETS_PER_OWNER - 1))}`,
    ),
  ],
);
