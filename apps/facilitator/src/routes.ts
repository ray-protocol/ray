import type { RejectionReason } from "@rayprotocol/core/payments";
import { Result } from "better-result";
import { Hono } from "hono";
import type { Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { createMiddleware } from "hono/factory";
import type { Ray } from "./ray.ts";

type AppEnv = { Bindings: Env; Variables: { owner: string; ray: Ray } };

const MAX_PAYMENT_BODY_BYTES = 64 * 1024;
const BEARER = /^Bearer ([A-Za-z0-9._~+/-]+=*)$/;

const unauthorized = (c: Context<AppEnv>) =>
  c.json({ error: "Unauthorized" }, 401, { "WWW-Authenticate": 'Bearer realm="Ray Facilitator"' });

const paymentBodyLimit = bodyLimit({
  maxSize: MAX_PAYMENT_BODY_BYTES,
  onError: (c) => c.json({ error: "A payment body is at most 64 KiB" }, 413),
});

function statusOf({ reason }: Readonly<{ reason: RejectionReason }>): 200 | 400 {
  return reason === "invalid_payload" ? 400 : 200;
}

export function createApp(rayFor: (env: Env) => Ray): Hono<AppEnv> {
  const withRay = createMiddleware<AppEnv>((c, next) => {
    c.set("ray", rayFor(c.env));
    return next();
  });

  const apiKeyAuth = createMiddleware<AppEnv>(async (c, next) => {
    const apiKey = BEARER.exec(c.req.header("Authorization") ?? "")?.[1];
    if (apiKey === undefined) {
      return unauthorized(c);
    }
    const owner = await c.var.ray.owners.ownerOfApiKey(apiKey);
    if (owner.isErr()) {
      if (owner.error._tag === "DatabaseError") {
        console.error(owner.error);
        return c.json({ error: owner.error.message }, 500);
      }
      return unauthorized(c);
    }
    c.set("owner", owner.value);
    return next();
  });

  return new Hono<AppEnv>()
    .onError((error, c) => {
      console.error(error);
      return c.json({ error: "The Facilitator failed. Try again" }, 500);
    })
    .get("/health", (c) => c.json({ status: "ok" }))
    .use(withRay)
    .use(apiKeyAuth)
    .get("/supported", (c) => c.json(c.var.ray.payments.supported()))
    .post("/verify", paymentBodyLimit, async (c) => {
      const body = (await Result.tryPromise(() => c.req.json<unknown>())).unwrapOr(undefined);
      const verified = await c.var.ray.payments.verify(c.var.owner, body);
      if (verified.isOk()) {
        return c.json(verified.value);
      }
      const { error } = verified;
      if (error._tag === "SettlementFailedError") {
        console.error(error);
        return c.json({ error: error.message }, 500);
      }
      return c.json(
        { isValid: false, invalidReason: error.reason, invalidMessage: error.message },
        statusOf(error),
      );
    })
    .post("/settle", paymentBodyLimit, async (c) => {
      const body = (await Result.tryPromise(() => c.req.json<unknown>())).unwrapOr(undefined);
      const settled = await c.var.ray.payments.settle(c.var.owner, body);
      if (settled.isOk()) {
        return c.json(settled.value);
      }
      const { error } = settled;
      if (error._tag === "PaymentNotRecordedError") {
        console.error(
          JSON.stringify({
            event: "payment_not_recorded",
            ...error.payment,
            reason: error.cause?.message ?? "The settle answer has no payer",
          }),
        );
        return c.json(error.response);
      }
      if (error._tag === "SettlementFailedError") {
        console.error(error);
        return c.json({ error: error.message }, 500);
      }
      return c.json(
        {
          success: false,
          errorReason: error.reason,
          errorMessage: error.message,
          transaction: "",
          network: error.network ?? "",
        },
        statusOf(error),
      );
    });
}
