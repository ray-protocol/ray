import type { ApiKeyRecord, IssuedApiKey, Limited, UnifiedWallet } from "@rayprotocol/core/owners";
import { createServerFn } from "@tanstack/react-start";
import { Result } from "better-result";
import { toWire } from "@/lib/wire";
import type { Wire } from "@/lib/wire";
import { ray } from "./ray.ts";
import { requireOwner } from "./session.ts";

export type OwnerData = {
  readonly owner: string;
  readonly wallets: Limited<UnifiedWallet>;
  readonly apiKeys: Limited<ApiKeyRecord>;
};

export const getOwnerData = createServerFn({ method: "GET" }).handler(
  async (): Promise<Wire<OwnerData>> => {
    const owner = await requireOwner();
    const { owners } = ray();
    const [wallets, apiKeys] = await Promise.all([
      owners.unifiedWallets(owner),
      owners.apiKeys(owner),
    ]);
    return toWire(
      Result.all([wallets, apiKeys]).map(([walletList, keyList]) => ({
        owner,
        wallets: walletList,
        apiKeys: keyList,
      })),
    );
  },
);

const nameIn = (input: unknown): string =>
  typeof input === "object" && input !== null && "name" in input && typeof input.name === "string"
    ? input.name
    : "";

const indexIn = (input: unknown): number =>
  typeof input === "object" && input !== null && "index" in input && Number.isInteger(input.index)
    ? Number(input.index)
    : -1;

export const createUnifiedWallet = createServerFn({ method: "POST" })
  .validator((input: unknown) => ({ name: nameIn(input) }))
  .handler(async ({ data }): Promise<Wire<UnifiedWallet>> =>
    toWire(await ray().owners.createUnifiedWallet(await requireOwner(), data.name)),
  );

export const renameUnifiedWallet = createServerFn({ method: "POST" })
  .validator((input: unknown) => ({ index: indexIn(input), name: nameIn(input) }))
  .handler(async ({ data }): Promise<Wire<UnifiedWallet>> =>
    toWire(await ray().owners.renameUnifiedWallet(await requireOwner(), data.index, data.name)),
  );

export const createApiKey = createServerFn({ method: "POST" }).handler(
  async (): Promise<Wire<IssuedApiKey>> =>
    toWire(await ray().owners.createApiKey(await requireOwner())),
);

export const revokeApiKey = createServerFn({ method: "POST" })
  .validator((input: unknown) => ({
    id: typeof input === "object" && input !== null && "id" in input ? String(input.id) : "",
  }))
  .handler(async ({ data }): Promise<Wire<null>> =>
    toWire((await ray().owners.revokeApiKey(await requireOwner(), data.id)).map(() => null)),
  );
