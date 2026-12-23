import type { SignInService } from "@rayprotocol/core/sign-in";
import { Result, TaggedError } from "better-result";

export type WebAuthDeps = {
  readonly signIn: SignInService;
  readonly homeDomain: string;
};

class UnreadableRequestError extends TaggedError("UnreadableRequestError")<{ message: string }> {}

const ANY_ORIGIN = { "Access-Control-Allow-Origin": "*" };
const NEVER_CACHED = { ...ANY_ORIGIN, "Cache-Control": "no-store" };
const UNSUPPORTED_PARAMETERS = ["memo", "client_domain"];

const refusal = (message: string): Response =>
  Response.json({ error: message }, { status: 400, headers: NEVER_CACHED });

const textOf = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

const transactionField = (body: unknown): string | undefined =>
  typeof body === "object" && body !== null && "transaction" in body
    ? textOf(body.transaction)
    : undefined;

const unreadable = (message: string) => () => new UnreadableRequestError({ message });

async function transactionOf(
  request: Request,
): Promise<Result<string | undefined, UnreadableRequestError>> {
  const contentType = (request.headers.get("Content-Type") ?? "").toLowerCase();
  if (contentType.startsWith("application/json")) {
    const body = await Result.tryPromise({
      try: () => request.json(),
      catch: unreadable("The body isn't valid JSON."),
    });
    return body.map(transactionField);
  }
  if (contentType.startsWith("application/x-www-form-urlencoded")) {
    const form = await Result.tryPromise({
      try: () => request.formData(),
      catch: unreadable("The body isn't a valid form."),
    });
    return form.map((fields) => textOf(fields.get("transaction")));
  }
  return Result.err(
    new UnreadableRequestError({
      message: "Send the transaction as JSON or as application/x-www-form-urlencoded.",
    }),
  );
}

export function stellarTomlResponse({ signIn }: Readonly<WebAuthDeps>): Response {
  return new Response(signIn.stellarToml(), {
    headers: { ...ANY_ORIGIN, "Content-Type": "text/plain; charset=utf-8" },
  });
}

export function webAuthChallengeResponse(
  { signIn, homeDomain }: Readonly<WebAuthDeps>,
  request: Request,
): Response {
  const { searchParams } = new URL(request.url);
  const unsupported = UNSUPPORTED_PARAMETERS.find((name) => searchParams.has(name));
  const requestedHomeDomain = searchParams.get("home_domain");
  const account = searchParams.get("account");
  if (unsupported !== undefined) {
    return refusal(`Ray doesn't support the ${unsupported} parameter.`);
  }
  if (requestedHomeDomain !== null && requestedHomeDomain !== homeDomain) {
    return refusal(`Ray doesn't serve the home domain ${requestedHomeDomain}.`);
  }
  if (account === null) {
    return refusal("The request needs an account.");
  }
  return signIn.challenge(account).match({
    ok: ({ transaction, networkPassphrase }) =>
      Response.json(
        { transaction, network_passphrase: networkPassphrase },
        { headers: NEVER_CACHED },
      ),
    err: ({ message }) => refusal(message),
  });
}

export async function webAuthTokenResponse(
  { signIn }: Readonly<WebAuthDeps>,
  request: Request,
): Promise<Response> {
  const transaction = await transactionOf(request);
  if (transaction.isErr()) {
    return refusal(transaction.error.message);
  }
  return (await signIn.signIn(transaction.value)).match({
    ok: ({ token }) => Response.json({ token }, { headers: NEVER_CACHED }),
    err: ({ message }) => refusal(message),
  });
}

export function webAuthPreflightResponse(): Response {
  return new Response(null, {
    status: 204,
    headers: {
      ...ANY_ORIGIN,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  });
}
