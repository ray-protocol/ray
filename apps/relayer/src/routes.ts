import { parseQuoteRequest, parseSubmitRequest } from "@rayprotocol/core/relayer";
import type { BadRequestError, RelayerService } from "@rayprotocol/core/relayer";
import { Result } from "better-result";
import { Hono } from "hono";
import type { Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { cors } from "hono/cors";
import { createMiddleware } from "hono/factory";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { RelayerFor } from "./ray.ts";

export type Schedule = (id: string) => Promise<void>;

export type ScheduleFor = (env: Env) => Schedule;

type AppEnv = { Bindings: Env; Variables: { relayer: RelayerService; schedule: Schedule } };

const MAX_BODY_BYTES = 64 * 1024;

const REFUSED: ReadonlySet<string> = new Set([
  "BadRequestError",
  "InvalidWalletError",
  "InvalidRecipientError",
  "NothingToWithdrawError",
  "LegAmountError",
  "NoRayFactoryError",
  "NotAWithdrawalError",
  "TransactionXdrError",
  "QuoteTooLongError",
  "UnknownLegDomainError",
  "WithdrawalSimulationError",
  "WithdrawalArgumentError",
]);

const UPSTREAM: ReadonlySet<string> = new Set([
  "EvmRpcError",
  "StellarRpcError",
  "StellarTransactionError",
  "IrisFeeRequestError",
  "NoFastTransferTierError",
]);

type Failure = { readonly _tag: string; readonly message: string };

type Answer = { readonly status: ContentfulStatusCode; readonly message: string };

function answerFor(error: Readonly<Failure>): Answer {
  if (REFUSED.has(error._tag)) {
    return { status: 400, message: error.message };
  }
  switch (error._tag) {
    case "QuoteLapsedError":
      return { status: 410, message: error.message };
    case "DailyLimitError":
      return { status: 429, message: error.message };
    case "WithdrawalNotFoundError":
      return { status: 404, message: error.message };
    default:
      return UPSTREAM.has(error._tag)
        ? {
            status: 502,
            message:
              "Ray couldn't reach Stellar, Circle or the chain. Nothing was signed. Try again.",
          }
        : { status: 500, message: "The Relayer failed. Try again." };
  }
}

function failed(c: Context<AppEnv>, error: Readonly<Failure>) {
  const { status, message } = answerFor(error);
  if (status >= 500) {
    console.error(error);
  }
  return c.json({ error: { code: error._tag, message } }, status);
}

async function parsedBody<T>(
  c: Context<AppEnv>,
  parse: (body: unknown) => Result<T, BadRequestError>,
): Promise<Result<T, BadRequestError>> {
  const body = (await Result.tryPromise(() => c.req.json<unknown>())).unwrapOr(undefined);
  return parse(body);
}

export function createApp(relayerFor: RelayerFor, scheduleFor: ScheduleFor): Hono<AppEnv> {
  const withRelayer = createMiddleware<AppEnv>((c, next) => {
    c.set("relayer", relayerFor(c.env));
    c.set("schedule", scheduleFor(c.env));
    return next();
  });

  return new Hono<AppEnv>()
    .onError((error, c) => {
      console.error(error);
      return c.json({ error: { code: "Failure", message: "The Relayer failed. Try again." } }, 500);
    })
    .use(cors({ origin: "*", allowMethods: ["GET", "POST", "OPTIONS"], maxAge: 600 }))
    .get("/health", (c) => c.json({ status: "ok" }))
    .use(withRelayer)
    .post(
      "/quotes",
      bodyLimit({
        maxSize: MAX_BODY_BYTES,
        onError: (c) =>
          c.json({ error: { code: "TooLarge", message: "A request is at most 64 KiB." } }, 413),
      }),
      async (c) => {
        const request = await parsedBody(c, parseQuoteRequest);
        if (request.isErr()) {
          return failed(c, request.error);
        }
        const quote = await c.var.relayer.quote(request.value);
        return quote.isOk() ? c.json(quote.value) : failed(c, quote.error);
      },
    )
    .post(
      "/withdrawals",
      bodyLimit({
        maxSize: MAX_BODY_BYTES,
        onError: (c) =>
          c.json({ error: { code: "TooLarge", message: "A request is at most 64 KiB." } }, 413),
      }),
      async (c) => {
        const transaction = await parsedBody(c, parseSubmitRequest);
        if (transaction.isErr()) {
          return failed(c, transaction.error);
        }
        const submitted = await c.var.relayer.submit(transaction.value);
        if (submitted.isErr()) {
          return failed(c, submitted.error);
        }
        await c.var.schedule(submitted.value.id);
        return c.json(submitted.value, 202);
      },
    )
    .get("/withdrawals/:id", async (c) => {
      const found = await c.var.relayer.status(c.req.param("id"));
      return found.isOk() ? c.json(found.value) : failed(c, found.error);
    })
    .get("/owners/:owner/wallets/:index/withdrawals", async (c) => {
      const index = Number(c.req.param("index"));
      const found = await c.var.relayer.history(c.req.param("owner"), index);
      return found.isOk() ? c.json(found.value) : failed(c, found.error);
    });
}
