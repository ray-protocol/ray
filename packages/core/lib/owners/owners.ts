import { apiKeys, unifiedWallets } from "@rayprotocol/db/schema";
import { Result, TaggedError } from "better-result";
import { and, asc, eq, sql } from "drizzle-orm";
import type { Address } from "viem";
import { query } from "../database.ts";
import type { Database, DatabaseError } from "../database.ts";
import {
  UNIFIED_WALLETS_PER_OWNER,
  receivingAddress,
  stellarReceivingAddress,
  walletId,
} from "../wallets.ts";
import type { WalletId } from "../wallets.ts";
import type { StellarContractId } from "../contract-id.ts";
import {
  API_KEY_SECRET_BYTES,
  apiKeyFor,
  apiKeyHash,
  apiKeyHint,
  ownerNamedIn,
} from "./api-keys.ts";
import { parseWalletName } from "./wallet-names.ts";
import type { WalletNameError } from "./wallet-names.ts";

export const API_KEYS_PER_OWNER = 10;

export type UnifiedWallet = {
  readonly index: number;
  readonly name: string;
  readonly walletId: WalletId;
  readonly receivingAddress: Address;
  readonly stellarReceivingAddress: StellarContractId;
};

export type ApiKeyRecord = {
  readonly id: string;
  readonly hint: string;
  readonly createdAt: number;
};

export type IssuedApiKey = ApiKeyRecord & { readonly apiKey: string };

export type Limited<T> = { readonly items: ReadonlyArray<T>; readonly limit: number };

export type OwnerServiceDeps = {
  readonly db: Database;
  readonly now: () => number;
  readonly randomBytes: (length: number) => Uint8Array;
  readonly newId: () => string;
};

export class UnifiedWalletsFullError extends TaggedError("UnifiedWalletsFullError")<{
  owner: string;
  message: string;
}> {
  constructor(args: Readonly<{ owner: string }>) {
    super({
      ...args,
      message: `An Owner has at most ${UNIFIED_WALLETS_PER_OWNER} Unified Wallets.`,
    });
  }
}

export class UnifiedWalletNotFoundError extends TaggedError("UnifiedWalletNotFoundError")<{
  owner: string;
  index: number;
  message: string;
}> {
  constructor(args: Readonly<{ owner: string; index: number }>) {
    super({
      ...args,
      message: `You have no Unified Wallet with the number ${args.index}. Open it from your Unified Wallets.`,
    });
  }
}

export class ApiKeysFullError extends TaggedError("ApiKeysFullError")<{
  owner: string;
  message: string;
}> {
  constructor(args: Readonly<{ owner: string }>) {
    super({
      ...args,
      message: `An Owner has at most ${API_KEYS_PER_OWNER} API keys. Revoke one first.`,
    });
  }
}

export class ApiKeyNotFoundError extends TaggedError("ApiKeyNotFoundError")<{
  owner: string;
  id: string;
  message: string;
}> {
  constructor(args: Readonly<{ owner: string; id: string }>) {
    super({ ...args, message: "This Owner has no such API key." });
  }
}

export class UnknownApiKeyError extends TaggedError("UnknownApiKeyError")<{
  message: string;
}> {
  constructor() {
    super({ message: "The API key isn't one that Ray issued, or it was revoked." });
  }
}

export type OwnerService = ReturnType<typeof createOwnerService>;

function unifiedWallet(owner: string, index: number, name: string): UnifiedWallet {
  const id = walletId(owner, index);
  return {
    index,
    name,
    walletId: id,
    receivingAddress: receivingAddress(id),
    stellarReceivingAddress: stellarReceivingAddress(id),
  };
}

export function createOwnerService({ db, now, randomBytes, newId }: OwnerServiceDeps) {
  return {
    unifiedWallets: async (owner: string): Promise<Result<Limited<UnifiedWallet>, DatabaseError>> =>
      (
        await query("list the Unified Wallets", () =>
          db
            .select({ walletIndex: unifiedWallets.walletIndex, name: unifiedWallets.name })
            .from(unifiedWallets)
            .where(eq(unifiedWallets.owner, owner))
            .orderBy(asc(unifiedWallets.walletIndex)),
        )
      ).map((rows) => ({
        items: rows.map(({ walletIndex, name }) => unifiedWallet(owner, walletIndex, name)),
        limit: UNIFIED_WALLETS_PER_OWNER,
      })),

    createUnifiedWallet: async (
      owner: string,
      name: string,
    ): Promise<
      Result<UnifiedWallet, WalletNameError | UnifiedWalletsFullError | DatabaseError>
    > => {
      const parsed = parseWalletName(name);
      if (parsed.isErr()) {
        return parsed;
      }
      const countFor = sql`(SELECT count(*) FROM ${unifiedWallets} WHERE owner = ${owner})`;
      const created = await query("create a Unified Wallet", () =>
        db.values<[number]>(
          sql`INSERT INTO ${unifiedWallets} (owner, wallet_index, name, created_at) SELECT ${owner}, ${countFor}, ${parsed.value}, ${now()} WHERE ${countFor} < ${UNIFIED_WALLETS_PER_OWNER} RETURNING wallet_index`,
        ),
      );
      return created.andThen(([row]) =>
        row === undefined
          ? Result.err(new UnifiedWalletsFullError({ owner }))
          : Result.ok(unifiedWallet(owner, row[0], parsed.value)),
      );
    },

    renameUnifiedWallet: async (
      owner: string,
      index: number,
      name: string,
    ): Promise<
      Result<UnifiedWallet, WalletNameError | UnifiedWalletNotFoundError | DatabaseError>
    > => {
      const parsed = parseWalletName(name);
      if (parsed.isErr()) {
        return parsed;
      }
      const renamed = await query("rename the Unified Wallet", () =>
        db
          .update(unifiedWallets)
          .set({ name: parsed.value })
          .where(and(eq(unifiedWallets.owner, owner), eq(unifiedWallets.walletIndex, index)))
          .returning({ walletIndex: unifiedWallets.walletIndex }),
      );
      return renamed.andThen((rows) =>
        rows.length === 0
          ? Result.err(new UnifiedWalletNotFoundError({ owner, index }))
          : Result.ok(unifiedWallet(owner, index, parsed.value)),
      );
    },

    apiKeys: async (owner: string): Promise<Result<Limited<ApiKeyRecord>, DatabaseError>> =>
      (
        await query("list the API keys", () =>
          db
            .select({ id: apiKeys.id, hint: apiKeys.hint, createdAt: apiKeys.createdAt })
            .from(apiKeys)
            .where(eq(apiKeys.owner, owner))
            .orderBy(asc(apiKeys.createdAt), asc(apiKeys.id)),
        )
      ).map((items) => ({ items, limit: API_KEYS_PER_OWNER })),

    createApiKey: async (
      owner: string,
    ): Promise<Result<IssuedApiKey, ApiKeysFullError | DatabaseError>> => {
      const apiKey = apiKeyFor(owner, randomBytes(API_KEY_SECRET_BYTES));
      const record = { id: newId(), hint: apiKeyHint(apiKey), createdAt: now() };
      const hash = await apiKeyHash(apiKey);
      const created = await query("issue an API key", () =>
        db.values<[string]>(
          sql`INSERT INTO ${apiKeys} (id, owner, hash, hint, created_at) SELECT ${record.id}, ${owner}, ${hash}, ${record.hint}, ${record.createdAt} WHERE (SELECT count(*) FROM ${apiKeys} WHERE owner = ${owner}) < ${API_KEYS_PER_OWNER} RETURNING id`,
        ),
      );
      return created.andThen((rows) =>
        rows.length === 0
          ? Result.err(new ApiKeysFullError({ owner }))
          : Result.ok({ ...record, apiKey }),
      );
    },

    revokeApiKey: async (
      owner: string,
      id: string,
    ): Promise<Result<void, ApiKeyNotFoundError | DatabaseError>> => {
      const revoked = await query("revoke the API key", () =>
        db
          .delete(apiKeys)
          .where(and(eq(apiKeys.id, id), eq(apiKeys.owner, owner)))
          .returning({ id: apiKeys.id }),
      );
      return revoked.andThen((rows) =>
        rows.length === 0
          ? Result.err(new ApiKeyNotFoundError({ owner, id }))
          : Result.ok(undefined),
      );
    },

    ownerOfApiKey: async (
      apiKey: string,
    ): Promise<Result<string, UnknownApiKeyError | DatabaseError>> => {
      const owner = ownerNamedIn(apiKey);
      if (owner === undefined) {
        return Result.err(new UnknownApiKeyError());
      }
      const hash = await apiKeyHash(apiKey);
      const found = await query("check the API key", () =>
        db
          .select({ id: apiKeys.id })
          .from(apiKeys)
          .where(and(eq(apiKeys.hash, hash), eq(apiKeys.owner, owner)))
          .limit(1),
      );
      return found.andThen((rows) =>
        rows.length === 0 ? Result.err(new UnknownApiKeyError()) : Result.ok(owner),
      );
    },
  };
}
