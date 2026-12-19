import { base32nopad } from "@scure/base";
import { StrKey } from "@stellar/stellar-base";

const PREFIX = "ray_sk_";
const HINT_LENGTH = 4;
const API_KEY = /^ray_sk_(G[A-Z2-7]{55})_[a-z2-7]{52}$/;

export const API_KEY_SECRET_BYTES = 32;

export function apiKeyFor(owner: string, secret: Uint8Array): string {
  return `${PREFIX}${owner}_${base32nopad.encode(secret).toLowerCase()}`;
}

export function apiKeyHint(apiKey: string): string {
  return apiKey.slice(-HINT_LENGTH);
}

export function ownerNamedIn(apiKey: string): string | undefined {
  const owner = API_KEY.exec(apiKey)?.[1];
  return owner !== undefined && StrKey.isValidEd25519PublicKey(owner) ? owner : undefined;
}

export async function apiKeyHash(apiKey: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(apiKey));
  return base32nopad.encode(new Uint8Array(digest)).toLowerCase();
}
