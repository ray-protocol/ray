import type { LegRequest } from "@rayprotocol/core/withdrawals";
import type { QuoteView, WithdrawalView } from "@rayprotocol/core/relayer";
import { Result, TaggedError } from "better-result";

export type PostInit = {
  readonly method: "POST";
  readonly headers: Readonly<{ "Content-Type": string }>;
  readonly body: string;
};

export type RelayerClientOptions = {
  readonly baseUrl: string;
  readonly fetch?: (url: string, init?: PostInit) => Promise<Response>;
};

export class RelayerUnreachableError extends TaggedError("RelayerUnreachableError")<{
  url: string;
  message: string;
  cause: unknown;
}> {
  constructor(args: Readonly<{ url: string; cause: unknown }>) {
    super({
      ...args,
      message:
        "Ray’s Relayer didn’t answer. Check your connection and try again. Nothing was signed.",
    });
  }
}

export class RelayerRefusedError extends TaggedError("RelayerRefusedError")<{
  status: number;
  code: string;
  message: string;
}> {}

export class RelayerAnswerError extends TaggedError("RelayerAnswerError")<{
  url: string;
  status: number;
  message: string;
}> {
  constructor(args: Readonly<{ url: string; status: number }>) {
    super({
      ...args,
      message: "Ray’s Relayer gave an answer that this page can’t read. Try again in a moment.",
    });
  }
}

export type RelayerClientError = RelayerUnreachableError | RelayerRefusedError | RelayerAnswerError;

export type QuoteRequest = {
  readonly owner: string;
  readonly index: number;
  readonly recipient: string;
  readonly legs: ReadonlyArray<LegRequest>;
};

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

const isQuote = (value: unknown): value is QuoteView =>
  isObject(value) &&
  "transaction" in value &&
  typeof value.transaction === "string" &&
  "legs" in value &&
  Array.isArray(value.legs) &&
  "owner" in value &&
  typeof value.owner === "string";

const isWithdrawal = (value: unknown): value is WithdrawalView =>
  isObject(value) &&
  "id" in value &&
  typeof value.id === "string" &&
  "status" in value &&
  typeof value.status === "string" &&
  "legs" in value &&
  Array.isArray(value.legs);

const areWithdrawals = (value: unknown): value is ReadonlyArray<WithdrawalView> =>
  Array.isArray(value) && value.every(isWithdrawal);

function refusal(status: number, body: unknown): RelayerRefusedError | undefined {
  if (
    isObject(body) &&
    "error" in body &&
    isObject(body.error) &&
    "code" in body.error &&
    typeof body.error.code === "string" &&
    "message" in body.error &&
    typeof body.error.message === "string"
  ) {
    return new RelayerRefusedError({
      status,
      code: body.error.code,
      message: body.error.message,
    });
  }
  return undefined;
}

export function createRelayerClient({ baseUrl, fetch: send = fetch }: RelayerClientOptions) {
  const root = baseUrl.replace(/\/+$/, "");

  async function call<T>(
    path: string,
    isAnswer: (body: unknown) => body is T,
    body?: unknown,
  ): Promise<Result<T, RelayerClientError>> {
    const url = `${root}${path}`;
    const response = await Result.tryPromise({
      try: () =>
        send(
          url,
          body === undefined
            ? undefined
            : {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
              },
        ),
      catch: (cause) => new RelayerUnreachableError({ url, cause }),
    });
    return (
      await response.andThenAsync((answered) =>
        Result.tryPromise({
          try: async () => {
            const json: unknown = await answered.json();
            return answered.ok && isAnswer(json)
              ? Result.ok(json)
              : Result.err(
                  (answered.ok ? undefined : refusal(answered.status, json)) ??
                    new RelayerAnswerError({ url, status: answered.status }),
                );
          },
          catch: () => new RelayerAnswerError({ url, status: answered.status }),
        }),
      )
    ).andThen((read) => read);
  }

  return {
    quote: ({ owner, index, recipient, legs }: QuoteRequest) =>
      call("/quotes", isQuote, {
        owner,
        index,
        recipient,
        legs: legs.map(({ chain, amount }) =>
          amount === undefined ? { chain } : { chain, amount: amount.toString() },
        ),
      }),
    submit: (transaction: string) => call("/withdrawals", isWithdrawal, { transaction }),
    status: (id: string) => call(`/withdrawals/${encodeURIComponent(id)}`, isWithdrawal),
    history: (owner: string, index: number) =>
      call(`/owners/${encodeURIComponent(owner)}/wallets/${index}/withdrawals`, areWithdrawals),
  };
}

export type RelayerClient = ReturnType<typeof createRelayerClient>;
