import { Result } from "better-result";
import { exports } from "cloudflare:workers";
import { Hono } from "hono";
import type { Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { createMiddleware } from "hono/factory";
import { admit } from "./admission.ts";
import type { Payment, PaymentRejectedError } from "./admission.ts";
import { apiKeyHash, ownerOfApiKey } from "./api-key.ts";
import { createOwnerApi } from "./owner-api.ts";
import type { x402Facilitator } from "@x402/core/facilitator";

type AppEnv = { Bindings: Env; Variables: { owner: string } };

const BEARER = /^Bearer ([A-Za-z0-9._~+/-]+=*)$/;
const MAX_PAYMENT_BODY_BYTES = 64 * 1024;

const unauthorized = (c: Context<AppEnv>) =>
  c.json({ error: "Unauthorized" }, 401, { "WWW-Authenticate": 'Bearer realm="Ray Facilitator"' });

const presentedCredential = (c: Context<AppEnv>) =>
  BEARER.exec(c.req.header("Authorization") ?? "")?.[1];

const apiKeyAuth = createMiddleware<AppEnv>(async (c, next) => {
  const apiKey = presentedCredential(c);
  const owner = apiKey === undefined ? undefined : ownerOfApiKey(apiKey);
  if (
    apiKey === undefined ||
    owner === undefined ||
    !(await exports.Owner.getByName(owner).hasApiKey(await apiKeyHash(apiKey)))
  ) {
    return unauthorized(c);
  }
  c.set("owner", owner);
  return next();
});

const paymentBodyLimit = bodyLimit({
  maxSize: MAX_PAYMENT_BODY_BYTES,
  onError: (c) => c.json({ error: "A payment body is at most 64 KiB" }, 413),
});

export type FacilitatorFor = (env: Env) => x402Facilitator;

export type AppDeps = {
  readonly facilitatorFor: FacilitatorFor;
  readonly now: () => number;
};

export function createApp({ facilitatorFor, now }: AppDeps): Hono<AppEnv> {
  const facilitators = new WeakMap<Env, x402Facilitator>();
  const rayFacilitator = (env: Env): x402Facilitator => {
    const cached = facilitators.get(env);
    if (cached !== undefined) {
      return cached;
    }
    const facilitator = facilitatorFor(env);
    facilitators.set(env, facilitator);
    return facilitator;
  };

  return new Hono<AppEnv>()
    .onError((error, c) => {
      console.error(error);
      return c.json({ error: "The Facilitator failed. Try again" }, 500);
    })
    .get("/health", (c) => c.json({ status: "ok" }))
    .route("/", createOwnerApi({ now }))
    .use(apiKeyAuth)
    .get("/supported", (c) => c.json(rayFacilitator(c.env).getSupported()))
    .post("/verify", paymentBodyLimit, async (c) => {
      const payment = await admitted(c);
      if (payment.isErr()) {
        const { reason, message } = payment.error;
        return c.json(
          { isValid: false, invalidReason: reason, invalidMessage: message },
          statusOf(payment.error),
        );
      }
      const { paymentPayload, paymentRequirements } = payment.value;
      return c.json(await rayFacilitator(c.env).verify(paymentPayload, paymentRequirements));
    })
    .post("/settle", paymentBodyLimit, async (c) => {
      const payment = await admitted(c);
      if (payment.isErr()) {
        const { reason, message, network } = payment.error;
        return c.json(
          {
            success: false,
            errorReason: reason,
            errorMessage: message,
            transaction: "",
            network: network ?? "",
          },
          statusOf(payment.error),
        );
      }
      const { paymentPayload, paymentRequirements } = payment.value;
      return c.json(await rayFacilitator(c.env).settle(paymentPayload, paymentRequirements));
    });
}

async function admitted(c: Context<AppEnv>): Promise<Result<Payment, PaymentRejectedError>> {
  const body = await Result.tryPromise(() => c.req.json<unknown>());
  return admit(c.var.owner, body.unwrapOr(undefined));
}

function statusOf({ reason }: Readonly<Pick<PaymentRejectedError, "reason">>): 200 | 400 {
  return reason === "invalid_payload" ? 400 : 200;
}
