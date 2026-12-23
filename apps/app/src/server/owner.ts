import type { ApiKeyRecord, IssuedApiKey, Limited, UnifiedWallet } from "@rayprotocol/core/owners";
import { createServerFn } from "@tanstack/react-start";
import { Result } from "better-result";
import { ServerError, toWire } from "@/lib/wire";
import type { Wire } from "@/lib/wire";
import { walletIndexIn } from "./input.ts";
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

const nameIn = (input: unknown): Result<string, ServerError> =>
  typeof input === "object" && input !== null && "name" in input && typeof input.name === "string"
    ? Result.ok(input.name)
    : Result.err(new ServerError({ message: "Enter a Wallet name, like Weather API." }));

export const createUnifiedWallet = createServerFn({ method: "POST" })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<Wire<UnifiedWallet>> => {
    const owner = await requireOwner();
    return toWire(
      await nameIn(data).andThenAsync((name) => ray().owners.createUnifiedWallet(owner, name)),
    );
  });

export const renameUnifiedWallet = createServerFn({ method: "POST" })
  .validator((input: unknown) => input)
  .handler(async ({ data }): Promise<Wire<UnifiedWallet>> => {
    const owner = await requireOwner();
    return toWire(
      await Result.all([walletIndexIn(data), nameIn(data)]).andThenAsync(([index, name]) =>
        ray().owners.renameUnifiedWallet(owner, index, name),
      ),
    );
  });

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
