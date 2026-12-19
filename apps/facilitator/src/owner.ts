import { UNIFIED_WALLETS_PER_OWNER } from "@rayprotocol/core/wallets";
import { migrations } from "@rayprotocol/db/migrations";
import { apiKeys as apiKeyRows, unifiedWallets as unifiedWalletRows } from "@rayprotocol/db/schema";
import { DurableObject } from "cloudflare:workers";
import { asc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/durable-sqlite";
import { migrate } from "drizzle-orm/durable-sqlite/migrator";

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

export class Owner extends DurableObject<Env> {
  private readonly db = drizzle(this.ctx.storage);

  async addApiKey(apiKey: Readonly<StoredApiKey>): Promise<ApiKeyCreation> {
    await this.migrate();
    if ((await this.apiKeys()).length >= API_KEYS_PER_OWNER) {
      return { status: "full" };
    }
    this.db.insert(apiKeyRows).values(apiKey).run();
    return { status: "created" };
  }

  async hasApiKey(hash: string): Promise<boolean> {
    return (
      (await this.stored()) &&
      this.db
        .select({ id: apiKeyRows.id })
        .from(apiKeyRows)
        .where(eq(apiKeyRows.hash, hash))
        .limit(1)
        .all().length > 0
    );
  }

  async apiKeys(): Promise<ReadonlyArray<ApiKeyRecord>> {
    if (!(await this.stored())) {
      return [];
    }
    return this.db
      .select({ id: apiKeyRows.id, hint: apiKeyRows.hint, createdAt: apiKeyRows.createdAt })
      .from(apiKeyRows)
      .orderBy(asc(apiKeyRows.createdAt), asc(apiKeyRows.id))
      .all();
  }

  async revokeApiKey(id: string): Promise<ApiKeyRevocation> {
    const revoked =
      (await this.stored()) &&
      this.db.delete(apiKeyRows).where(eq(apiKeyRows.id, id)).returning({ id: apiKeyRows.id }).all()
        .length > 0;
    return revoked ? { status: "revoked" } : { status: "not-found" };
  }

  async createUnifiedWallet(createdAt: number): Promise<UnifiedWalletCreation> {
    await this.migrate();
    const index = (await this.unifiedWallets()).length;
    if (index >= UNIFIED_WALLETS_PER_OWNER) {
      return { status: "full" };
    }
    this.db.insert(unifiedWalletRows).values({ walletIndex: index, createdAt }).run();
    return { status: "created", index };
  }

  async unifiedWallets(): Promise<ReadonlyArray<number>> {
    if (!(await this.stored())) {
      return [];
    }
    return this.db
      .select({ walletIndex: unifiedWalletRows.walletIndex })
      .from(unifiedWalletRows)
      .orderBy(asc(unifiedWalletRows.walletIndex))
      .all()
      .map(({ walletIndex }) => walletIndex);
  }

  private async stored(): Promise<boolean> {
    const migratedBefore =
      this.ctx.storage.sql
        .exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '__drizzle_migrations'")
        .toArray().length > 0;
    if (migratedBefore) {
      await this.migrate();
    }
    return migratedBefore;
  }

  private migrate(): Promise<void> {
    return migrate(this.db, migrations);
  }
}
