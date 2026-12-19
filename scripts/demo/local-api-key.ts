import { randomBytes, randomUUID } from "node:crypto";
import { createOwnerService } from "@rayprotocol/core/owners";
import type { ApiKeysFullError, DatabaseError, OwnerService } from "@rayprotocol/core/owners";
import { LOCAL_DATABASE_ID, localStateDir } from "@rayprotocol/db/migrations";
import { Result } from "better-result";
import { drizzle } from "drizzle-orm/d1";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

type LocalApiKey = { readonly apiKey: string; readonly issued: boolean };

async function keyFor(
  { ownerOfApiKey, createApiKey }: Pick<OwnerService, "ownerOfApiKey" | "createApiKey">,
  owner: string,
  saved: string | undefined,
): Promise<Result<LocalApiKey, ApiKeysFullError | DatabaseError>> {
  if (saved !== undefined) {
    const known = await ownerOfApiKey(saved);
    if (known.isErr() && known.error._tag === "DatabaseError") {
      return Result.err(known.error);
    }
    if (known.isOk() && known.value === owner) {
      return Result.ok({ apiKey: saved, issued: false });
    }
  }
  return (await createApiKey(owner)).map(({ apiKey }) => ({ apiKey, issued: true }));
}

export async function localApiKey(
  owner: string,
  saved: string | undefined,
): Promise<Result<LocalApiKey, ApiKeysFullError | DatabaseError>> {
  const miniflare = new Miniflare(
    convertV4MiniflareOptions({
      resourcePersistencePath: `${localStateDir}/v3`,
      modules: true,
      script: "export default {}",
      d1Databases: { DB: LOCAL_DATABASE_ID },
    }),
  );
  const owners = createOwnerService({
    db: drizzle(await miniflare.getD1Database("DB")),
    now: Date.now,
    randomBytes: (length) => new Uint8Array(randomBytes(length)),
    newId: randomUUID,
  });
  const key = await keyFor(owners, owner, saved);
  await miniflare.dispose();
  return key;
}
