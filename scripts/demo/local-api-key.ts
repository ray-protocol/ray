import { randomBytes, randomUUID } from "node:crypto";
import { createOwnerService } from "@rayprotocol/core/owners";
import type { ApiKeysFullError, DatabaseError } from "@rayprotocol/core/owners";
import { LOCAL_DATABASE_ID, localStateDir } from "@rayprotocol/db/migrations";
import { Result } from "better-result";
import { drizzle } from "drizzle-orm/d1";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

export async function localApiKey(
  owner: string,
  saved: string | undefined,
): Promise<
  Result<{ readonly apiKey: string; readonly issued: boolean }, ApiKeysFullError | DatabaseError>
> {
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
  const known =
    saved === undefined ? undefined : (await owners.ownerOfApiKey(saved)).unwrapOr(undefined);
  const key =
    saved !== undefined && known === owner
      ? Result.ok({ apiKey: saved, issued: false })
      : (await owners.createApiKey(owner)).map(({ apiKey }) => ({ apiKey, issued: true }));
  await miniflare.dispose();
  return key;
}
