import { createOwnerService } from "@rayprotocol/core/owners";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";

const issued = new Map<string, Promise<string>>();

const owners = () =>
  createOwnerService({
    db: drizzle(env.DB),
    now: () => 0,
    randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
    newId: () => crypto.randomUUID(),
  });

export async function newApiKey(
  owner: string,
): Promise<{ readonly id: string; readonly apiKey: string }> {
  return (await owners().createApiKey(owner)).unwrap();
}

export async function revokeApiKey(owner: string, id: string): Promise<void> {
  (await owners().revokeApiKey(owner, id)).unwrap();
}

export function issueApiKey(owner: string): Promise<string> {
  const known = issued.get(owner);
  if (known !== undefined) {
    return known;
  }
  const apiKey = newApiKey(owner).then(({ apiKey: key }) => key);
  issued.set(owner, apiKey);
  return apiKey;
}
