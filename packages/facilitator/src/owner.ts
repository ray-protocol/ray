import { DurableObject } from "cloudflare:workers";

export const UNIFIED_WALLETS_PER_OWNER = 3;
export const API_KEYS_PER_OWNER = 10;

export type ApiKeyRecord = {
  readonly id: string;
  readonly hint: string;
  readonly createdAt: number;
};

export type StoredApiKey = ApiKeyRecord & { readonly hash: string };

export type ApiKeyCreation = { readonly status: "created" } | { readonly status: "full" };

export type ApiKeyRevocation = { readonly status: "revoked" } | { readonly status: "not-found" };

export type UnifiedWalletCreation =
  | { readonly status: "created"; readonly index: number }
  | { readonly status: "full" };

type ApiKeyRow = { id: string; hint: string; created_at: number };

export class Owner extends DurableObject<Env> {
  addApiKey({ id, hash, hint, createdAt }: Readonly<StoredApiKey>): ApiKeyCreation {
    this.ctx.storage.sql.exec(
      "CREATE TABLE IF NOT EXISTS api_keys (id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, hint TEXT NOT NULL, created_at INTEGER NOT NULL)",
    );
    if (this.apiKeys().length >= API_KEYS_PER_OWNER) {
      return { status: "full" };
    }
    this.ctx.storage.sql.exec(
      "INSERT INTO api_keys (id, hash, hint, created_at) VALUES (?, ?, ?, ?)",
      id,
      hash,
      hint,
      createdAt,
    );
    return { status: "created" };
  }

  hasApiKey(hash: string): boolean {
    return (
      this.hasTable("api_keys") &&
      this.ctx.storage.sql.exec("SELECT 1 FROM api_keys WHERE hash = ? LIMIT 1", hash).toArray()
        .length > 0
    );
  }

  apiKeys(): ReadonlyArray<ApiKeyRecord> {
    if (!this.hasTable("api_keys")) {
      return [];
    }
    return this.ctx.storage.sql
      .exec<ApiKeyRow>("SELECT id, hint, created_at FROM api_keys ORDER BY created_at, id")
      .toArray()
      .map(({ id, hint, created_at }) => ({ id, hint, createdAt: created_at }));
  }

  revokeApiKey(id: string): ApiKeyRevocation {
    const revoked =
      this.hasTable("api_keys") &&
      this.ctx.storage.sql.exec("DELETE FROM api_keys WHERE id = ?", id).rowsWritten > 0;
    return revoked ? { status: "revoked" } : { status: "not-found" };
  }

  createUnifiedWallet(createdAt: number): UnifiedWalletCreation {
    this.ctx.storage.sql.exec(
      `CREATE TABLE IF NOT EXISTS unified_wallets (wallet_index INTEGER PRIMARY KEY CHECK (wallet_index BETWEEN 0 AND ${UNIFIED_WALLETS_PER_OWNER - 1}), created_at INTEGER NOT NULL)`,
    );
    const index = this.unifiedWallets().length;
    if (index >= UNIFIED_WALLETS_PER_OWNER) {
      return { status: "full" };
    }
    this.ctx.storage.sql.exec(
      "INSERT INTO unified_wallets (wallet_index, created_at) VALUES (?, ?)",
      index,
      createdAt,
    );
    return { status: "created", index };
  }

  unifiedWallets(): ReadonlyArray<number> {
    if (!this.hasTable("unified_wallets")) {
      return [];
    }
    return this.ctx.storage.sql
      .exec<{ wallet_index: number }>(
        "SELECT wallet_index FROM unified_wallets ORDER BY wallet_index",
      )
      .toArray()
      .map(({ wallet_index }) => wallet_index);
  }

  private hasTable(name: string): boolean {
    return (
      this.ctx.storage.sql
        .exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?", name)
        .toArray().length > 0
    );
  }
}
