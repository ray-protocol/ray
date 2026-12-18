import { exports } from "cloudflare:workers";
import { API_KEY_SECRET_BYTES, apiKeyFor, apiKeyHash, apiKeyHint } from "../src/api-key.ts";

export async function issueApiKey(owner: string): Promise<string> {
  const apiKey = apiKeyFor(owner, crypto.getRandomValues(new Uint8Array(API_KEY_SECRET_BYTES)));
  await exports.Owner.getByName(owner).addApiKey({
    id: crypto.randomUUID(),
    hash: await apiKeyHash(apiKey),
    hint: apiKeyHint(apiKey),
    createdAt: 0,
  });
  return apiKey;
}
