import { Result, TaggedError } from "better-result";

export const RAY_API_URL: string = import.meta.env.VITE_RAY_API_URL ?? "http://localhost:8787";

export type UnifiedWallet = {
  readonly index: number;
  readonly walletId: string;
  readonly receivingAddress: string;
};

export type ApiKeyRecord = {
  readonly id: string;
  readonly hint: string;
  readonly createdAt: number;
};

export type NewApiKey = ApiKeyRecord & { readonly apiKey: string };

export type Challenge = { readonly transaction: string; readonly networkPassphrase: string };

export class SessionExpiredError extends TaggedError("SessionExpiredError")<{
  message: string;
}> {}

export class RayApiError extends TaggedError("RayApiError")<{
  status: number;
  message: string;
}> {}

export class RayUnreachableError extends TaggedError("RayUnreachableError")<{
  message: string;
  cause: unknown;
}> {}

export type ApiError = SessionExpiredError | RayApiError | RayUnreachableError;

type Request = {
  readonly method: "GET" | "POST" | "DELETE";
  readonly path: string;
  readonly token?: string;
  readonly body?: Readonly<Record<string, string>>;
};

const isUnifiedWallet = (value: unknown): value is UnifiedWallet =>
  typeof value === "object" &&
  value !== null &&
  "index" in value &&
  typeof value.index === "number" &&
  "walletId" in value &&
  typeof value.walletId === "string" &&
  "receivingAddress" in value &&
  typeof value.receivingAddress === "string";

const isApiKeyRecord = (value: unknown): value is ApiKeyRecord =>
  typeof value === "object" &&
  value !== null &&
  "id" in value &&
  typeof value.id === "string" &&
  "hint" in value &&
  typeof value.hint === "string" &&
  "createdAt" in value &&
  typeof value.createdAt === "number";

const isNewApiKey = (value: unknown): value is NewApiKey =>
  isApiKeyRecord(value) && "apiKey" in value && typeof value.apiKey === "string";

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

const walletsIn = (json: unknown): ReadonlyArray<UnifiedWallet> | undefined =>
  isObject(json) &&
  "wallets" in json &&
  Array.isArray(json.wallets) &&
  json.wallets.every(isUnifiedWallet)
    ? json.wallets
    : undefined;

const apiKeysIn = (json: unknown): ReadonlyArray<ApiKeyRecord> | undefined =>
  isObject(json) &&
  "apiKeys" in json &&
  Array.isArray(json.apiKeys) &&
  json.apiKeys.every(isApiKeyRecord)
    ? json.apiKeys
    : undefined;

const tokenIn = (json: unknown): string | undefined =>
  isObject(json) && "token" in json && typeof json.token === "string" ? json.token : undefined;

const ownerIn = (json: unknown): string | undefined =>
  isObject(json) && "owner" in json && typeof json.owner === "string" ? json.owner : undefined;

const errorIn = (json: unknown): string | undefined =>
  isObject(json) && "error" in json && typeof json.error === "string" ? json.error : undefined;

const challengeIn = (json: unknown): Challenge | undefined =>
  isObject(json) &&
  "transaction" in json &&
  typeof json.transaction === "string" &&
  "network_passphrase" in json &&
  typeof json.network_passphrase === "string"
    ? { transaction: json.transaction, networkPassphrase: json.network_passphrase }
    : undefined;

function headersFor(token: string | undefined, hasBody: boolean): Headers {
  const headers = new Headers();
  if (token !== undefined) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (hasBody) {
    headers.set("Content-Type", "application/json");
  }
  return headers;
}

async function call<T>(
  { method, path, token, body }: Request,
  parse: (value: unknown) => T | undefined,
): Promise<Result<T, ApiError>> {
  const response = await Result.tryPromise({
    try: () =>
      fetch(new URL(path, RAY_API_URL), {
        method,
        headers: headersFor(token, body !== undefined),
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    catch: (cause) =>
      new RayUnreachableError({
        message: "Ray didn't answer. Check your connection and try again",
        cause,
      }),
  });
  if (response.isErr()) {
    return response;
  }
  const { status, ok } = response.value;
  const json: unknown =
    status === 204
      ? null
      : (await Result.tryPromise(() => response.value.json())).unwrapOr(undefined);
  if (status === 401 && token !== undefined) {
    return Result.err(new SessionExpiredError({ message: "Your session ended. Sign in again" }));
  }
  const parsed = ok ? parse(json) : undefined;
  if (parsed === undefined) {
    return Result.err(
      new RayApiError({
        status,
        message: errorIn(json) ?? `Ray answered ${status}. Try again`,
      }),
    );
  }
  return Result.ok(parsed);
}

export function challengeFor(account: string): Promise<Result<Challenge, ApiError>> {
  return call({ method: "GET", path: `/auth?account=${encodeURIComponent(account)}` }, challengeIn);
}

export function sessionFor(signedChallenge: string): Promise<Result<string, ApiError>> {
  return call({ method: "POST", path: "/auth", body: { transaction: signedChallenge } }, tokenIn);
}

export function ownerOf(token: string): Promise<Result<string, ApiError>> {
  return call({ method: "GET", path: "/owner", token }, ownerIn);
}

export function unifiedWallets(
  token: string,
): Promise<Result<ReadonlyArray<UnifiedWallet>, ApiError>> {
  return call({ method: "GET", path: "/owner/wallets", token }, walletsIn);
}

export function createUnifiedWallet(token: string): Promise<Result<UnifiedWallet, ApiError>> {
  return call({ method: "POST", path: "/owner/wallets", token }, (json) =>
    isUnifiedWallet(json) ? json : undefined,
  );
}

export function apiKeys(token: string): Promise<Result<ReadonlyArray<ApiKeyRecord>, ApiError>> {
  return call({ method: "GET", path: "/owner/api-keys", token }, apiKeysIn);
}

export function createApiKey(token: string): Promise<Result<NewApiKey, ApiError>> {
  return call({ method: "POST", path: "/owner/api-keys", token }, (json) =>
    isNewApiKey(json) ? json : undefined,
  );
}

export function revokeApiKey(token: string, id: string): Promise<Result<true, ApiError>> {
  return call(
    { method: "DELETE", path: `/owner/api-keys/${encodeURIComponent(id)}`, token },
    () => true as const,
  );
}
