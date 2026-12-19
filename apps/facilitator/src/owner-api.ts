import { UNIFIED_WALLETS_PER_OWNER, receivingAddress, walletId } from "@rayprotocol/core/wallets";
import type { WalletId } from "@rayprotocol/core/wallets";
import type { Address } from "viem";
import { Result } from "better-result";
import { exports } from "cloudflare:workers";
import { Hono } from "hono";
import type { Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { createMiddleware } from "hono/factory";
import { API_KEY_SECRET_BYTES, apiKeyFor, apiKeyHash, apiKeyHint, bearerToken } from "./api-key.ts";
import { API_KEYS_PER_OWNER } from "./owner.ts";
import {
  CHALLENGE_NONCE_BYTES,
  challengeFor,
  NETWORK_PASSPHRASE,
  ownerOfChallenge,
  ownerOfSession,
  sessionFor,
} from "./sign-in.ts";
import type { SignInConfig } from "./sign-in.ts";

export type OwnerApiEnv = { Bindings: Env; Variables: { owner: string } };

export type OwnerApiDeps = { readonly now: () => number };

type UnifiedWallet = {
  readonly index: number;
  readonly walletId: WalletId;
  readonly receivingAddress: Address;
};

const MAX_CHALLENGE_BODY_BYTES = 8 * 1024;

const signInConfig = (c: Context<OwnerApiEnv>): SignInConfig => ({
  signingKey: c.env.SEP10_SIGNING_KEY,
  sessionSecret: c.env.SESSION_SECRET,
  homeDomain: c.env.HOME_DOMAIN,
  webAuthDomain: c.env.WEB_AUTH_DOMAIN,
});

const websiteOnly = cors({
  origin: (origin, c: Context<OwnerApiEnv>) => (origin === c.env.WEBSITE_ORIGIN ? origin : null),
  allowMethods: ["GET", "POST", "DELETE"],
  allowHeaders: ["Authorization", "Content-Type"],
  maxAge: 600,
});

const sessionAuth = createMiddleware<OwnerApiEnv>(async (c, next) => {
  const token = bearerToken(c.req.header("Authorization"));
  const owner = token === undefined ? undefined : await ownerOfSession(signInConfig(c), token);
  if (owner === undefined) {
    return c.json({ error: "Sign in again" }, 401, {
      "WWW-Authenticate": 'Bearer realm="Ray website"',
    });
  }
  c.set("owner", owner);
  return next();
});

const challengeBodyLimit = bodyLimit({
  maxSize: MAX_CHALLENGE_BODY_BYTES,
  onError: (c) => c.json({ error: "A challenge body is at most 8 KiB" }, 413),
});

const ownerStub = (c: Context<OwnerApiEnv>) => exports.Owner.getByName(c.var.owner);

function unifiedWallet(owner: string, index: number): UnifiedWallet {
  const id = walletId(owner, index);
  return { index, walletId: id, receivingAddress: receivingAddress(id) };
}

export function createOwnerApi({ now }: OwnerApiDeps): Hono<OwnerApiEnv> {
  return new Hono<OwnerApiEnv>()
    .use("/auth", websiteOnly)
    .use("/owner/*", websiteOnly)
    .get("/auth", (c) => {
      const challenge = challengeFor(signInConfig(c), {
        account: c.req.query("account") ?? "",
        nonce: crypto.getRandomValues(new Uint8Array(CHALLENGE_NONCE_BYTES)),
        nowMs: now(),
      });
      if (challenge.isErr()) {
        return c.json({ error: challenge.error.message }, 400);
      }
      return c.json({ transaction: challenge.value, network_passphrase: NETWORK_PASSPHRASE });
    })
    .post("/auth", challengeBodyLimit, async (c) => {
      const body = (await Result.tryPromise(() => c.req.json<unknown>())).unwrapOr(undefined);
      const transaction =
        typeof body === "object" && body !== null && "transaction" in body
          ? body.transaction
          : undefined;
      const owner = ownerOfChallenge(signInConfig(c), transaction, now());
      if (owner.isErr()) {
        return c.json(
          { error: owner.error.message },
          owner.error.match({
            MalformedChallengeError: () => 400 as const,
            ChallengeRejectedError: () => 401 as const,
          }),
        );
      }
      return c.json({ token: await sessionFor(signInConfig(c), owner.value, now()) });
    })
    .use("/owner/*", sessionAuth)
    .get("/owner", (c) => c.json({ owner: c.var.owner }))
    .get("/owner/wallets", async (c) => {
      const indexes = await ownerStub(c).unifiedWallets();
      return c.json({
        wallets: indexes.map((index) => unifiedWallet(c.var.owner, index)),
        limit: UNIFIED_WALLETS_PER_OWNER,
      });
    })
    .post("/owner/wallets", async (c) => {
      const created = await ownerStub(c).createUnifiedWallet(now());
      if (created.status === "full") {
        return c.json(
          { error: `An Owner has at most ${UNIFIED_WALLETS_PER_OWNER} Unified Wallets` },
          409,
        );
      }
      return c.json(unifiedWallet(c.var.owner, created.index), 201);
    })
    .get("/owner/api-keys", async (c) =>
      c.json({ apiKeys: await ownerStub(c).apiKeys(), limit: API_KEYS_PER_OWNER }),
    )
    .post("/owner/api-keys", async (c) => {
      const apiKey = apiKeyFor(
        c.var.owner,
        crypto.getRandomValues(new Uint8Array(API_KEY_SECRET_BYTES)),
      );
      const record = { id: crypto.randomUUID(), hint: apiKeyHint(apiKey), createdAt: now() };
      const added = await ownerStub(c).addApiKey({ ...record, hash: await apiKeyHash(apiKey) });
      if (added.status === "full") {
        return c.json(
          { error: `An Owner has at most ${API_KEYS_PER_OWNER} API keys. Revoke one first` },
          409,
        );
      }
      return c.json({ ...record, apiKey }, 201);
    })
    .delete("/owner/api-keys/:id", async (c) => {
      const revoked = await ownerStub(c).revokeApiKey(c.req.param("id"));
      if (revoked.status === "not-found") {
        return c.json({ error: "This Owner has no such API key" }, 404);
      }
      return c.body(null, 204);
    });
}
