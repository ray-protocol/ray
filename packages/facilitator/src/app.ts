import { Result } from "better-result";
import { exports } from "cloudflare:workers";
import { Hono } from "hono";
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import { admit } from "./admission.ts";
import type { Payment, PaymentRejectedError } from "./admission.ts";
import {
  API_KEY_SECRET_BYTES,
  apiKeyFor,
  apiKeyHash,
  isOwner,
  ownerOfApiKey,
  sha256,
} from "./api-key.ts";
import { rayFacilitator } from "./evm.ts";

type AppEnv = { Bindings: Env; Variables: { owner: string } };

const BEARER = /^Bearer ([A-Za-z0-9._~+/-]+=*)$/;

const unauthorized = (c: Context<AppEnv>) =>
  c.json({ error: "Unauthorized" }, 401, { "WWW-Authenticate": 'Bearer realm="Ray Facilitator"' });

const bearerToken = (c: Context<AppEnv>) => BEARER.exec(c.req.header("Authorization") ?? "")?.[1];

const seedToken = createMiddleware<AppEnv>(async (c, next) => {
  const token = bearerToken(c);
  if (token === undefined || !(await isSeedToken(token, c.env.SEED_TOKEN))) {
    return unauthorized(c);
  }
  return next();
});

const apiKey = createMiddleware<AppEnv>(async (c, next) => {
  const token = bearerToken(c);
  const owner = token === undefined ? undefined : ownerOfApiKey(token);
  if (
    token === undefined ||
    owner === undefined ||
    !(await exports.Owner.getByName(owner).hasApiKey(await apiKeyHash(token)))
  ) {
    return unauthorized(c);
  }
  c.set("owner", owner);
  return next();
});

export const app: Hono<AppEnv> = new Hono<AppEnv>()
  .get("/health", (c) => c.json({ status: "ok" }))
  .post("/owners/:owner/api-keys", seedToken, async (c) => {
    const owner = c.req.param("owner");
    if (!isOwner(owner)) {
      return c.json({ error: `The Owner must be a G… Stellar address, got "${owner}"` }, 400);
    }
    const key = apiKeyFor(owner, crypto.getRandomValues(new Uint8Array(API_KEY_SECRET_BYTES)));
    await exports.Owner.getByName(owner).addApiKey(await apiKeyHash(key));
    return c.json({ owner, apiKey: key }, 201);
  })
  .use(apiKey)
  .get("/supported", (c) => c.json(facilitator(c).getSupported()))
  .post("/verify", async (c) =>
    (await payment(c)).match<Promise<Response>>({
      ok: async ({ paymentPayload, paymentRequirements }) =>
        c.json(await facilitator(c).verify(paymentPayload, paymentRequirements)),
      err: (rejection) =>
        Promise.resolve(
          c.json(
            { isValid: false, invalidReason: rejection.reason, invalidMessage: rejection.message },
            rejection.malformed ? 400 : 200,
          ),
        ),
    }),
  )
  .post("/settle", async (c) =>
    (await payment(c)).match<Promise<Response>>({
      ok: async ({ paymentPayload, paymentRequirements }) =>
        c.json(await facilitator(c).settle(paymentPayload, paymentRequirements)),
      err: (rejection) =>
        Promise.resolve(
          c.json(
            {
              success: false,
              errorReason: rejection.reason,
              errorMessage: rejection.message,
              transaction: "",
              network: rejection.network,
            },
            rejection.malformed ? 400 : 200,
          ),
        ),
    }),
  );

async function payment(c: Context<AppEnv>): Promise<Result<Payment, PaymentRejectedError>> {
  const body = await Result.tryPromise(() => c.req.json<unknown>());
  return admit(c.var.owner, body.unwrapOr(undefined));
}

function facilitator(c: Context<AppEnv>) {
  return rayFacilitator(c.env).unwrap();
}

async function isSeedToken(token: string, expected: string): Promise<boolean> {
  return crypto.subtle.timingSafeEqual(await sha256(token), await sha256(expected));
}
