import { panic } from "better-result";
import { exports } from "cloudflare:workers";
import { API_KEY_SECRET_BYTES, apiKeyFor, apiKeyHash, apiKeyHint } from "../src/api-key.ts";

const issued = new Map<string, Promise<string>>();

async function addApiKey(owner: string): Promise<string> {
  const apiKey = apiKeyFor(owner, crypto.getRandomValues(new Uint8Array(API_KEY_SECRET_BYTES)));
  const added = await exports.Owner.getByName(owner).addApiKey({
    id: crypto.randomUUID(),
    hash: await apiKeyHash(apiKey),
    hint: apiKeyHint(apiKey),
    createdAt: 0,
  });
  if (added.status !== "created") {
    return panic(`The Owner ${owner} has no room for another API key`);
  }
  return apiKey;
}

export function issueApiKey(owner: string): Promise<string> {
  const known = issued.get(owner);
  if (known !== undefined) {
    return known;
  }
  const apiKey = addApiKey(owner);
  issued.set(owner, apiKey);
  return apiKey;
}
