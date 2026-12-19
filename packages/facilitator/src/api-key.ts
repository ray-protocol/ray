import { base32nopad } from "@scure/base";
import { StrKey } from "@stellar/stellar-base";

const PREFIX = "ray_sk_";
const HINT_LENGTH = 4;
const BEARER = /^Bearer ([A-Za-z0-9._~+/-]+=*)$/;
const API_KEY = /^ray_sk_(G[A-Z2-7]{55})_[a-z2-7]{52}$/;
export const API_KEY_SECRET_BYTES = 32;

export function apiKeyFor(owner: string, secret: Uint8Array): string {
  return `${PREFIX}${owner}_${base32nopad.encode(secret).toLowerCase()}`;
}

export function bearerToken(authorization: string | undefined): string | undefined {
  return BEARER.exec(authorization ?? "")?.[1];
}

export function apiKeyHint(apiKey: string): string {
  return apiKey.slice(-HINT_LENGTH);
}

export function ownerOfApiKey(apiKey: string): string | undefined {
  const owner = API_KEY.exec(apiKey)?.[1];
  return owner !== undefined && isOwner(owner) ? owner : undefined;
}

function isOwner(owner: string): boolean {
  return StrKey.isValidEd25519PublicKey(owner);
}

async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

export async function apiKeyHash(apiKey: string): Promise<string> {
  return base32nopad.encode(await sha256(apiKey)).toLowerCase();
}
