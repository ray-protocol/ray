import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const unifiedWallets = sqliteTable(
  "unified_wallets",
  {
    owner: text("owner").notNull(),
    walletIndex: integer("wallet_index").notNull(),
    name: text("name").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [primaryKey({ columns: [table.owner, table.walletIndex] })],
);

export const apiKeys = sqliteTable(
  "api_keys",
  {
    id: text("id").primaryKey(),
    owner: text("owner").notNull(),
    hash: text("hash").notNull().unique(),
    hint: text("hint").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [index("api_keys_owner").on(table.owner, table.createdAt)],
);

export type UnifiedWalletRow = typeof unifiedWallets.$inferSelect;

export type ApiKeyRow = typeof apiKeys.$inferSelect;

export const payments = sqliteTable(
  "payments",
  {
    chain: text("chain").notNull(),
    receivingAddress: text("receiving_address").notNull(),
    transactionHash: text("transaction_hash").notNull(),
    logIndex: integer("log_index").notNull(),
    sender: text("sender").notNull(),
    amount: text("amount").notNull(),
    blockNumber: integer("block_number").notNull(),
    paidAt: integer("paid_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.chain, table.transactionHash, table.logIndex] }),
    index("payments_receiving_address").on(table.receivingAddress, table.paidAt),
  ],
);

export const paymentScans = sqliteTable(
  "payment_scans",
  {
    chain: text("chain").notNull(),
    receivingAddress: text("receiving_address").notNull(),
    readTo: integer("read_to").notNull(),
    unread: text("unread").notNull(),
  },
  (table) => [primaryKey({ columns: [table.chain, table.receivingAddress] })],
);

export const withdrawals = sqliteTable(
  "withdrawals",
  {
    id: text("id").primaryKey(),
    owner: text("owner").notNull(),
    walletIndex: integer("wallet_index").notNull(),
    createdAt: integer("created_at").notNull(),
    progress: text("progress").notNull(),
    attempts: integer("attempts").notNull(),
    stopped: text("stopped"),
    rejected: text("rejected"),
  },
  (table) => [index("withdrawals_wallet").on(table.owner, table.walletIndex, table.createdAt)],
);
