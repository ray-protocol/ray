import { Result, TaggedError } from "better-result";
import { isHex } from "viem";
import type { Hex } from "viem";
import { parseCctpMessage } from "./message.ts";
import type { CctpMessage, MalformedCctpMessageError } from "./message.ts";
import { IRIS_SANDBOX, STELLAR_TESTNET } from "../testnet.ts";

export type AttestedMessage = {
  readonly message: Hex;
  readonly attestation: Hex;
  readonly header: CctpMessage;
};

export type IrisDeps = {
  readonly fetch: (url: string) => Promise<Response>;
  readonly sleep: (ms: number) => Promise<void>;
  readonly now: () => number;
};

export type AttestationRequest = {
  readonly sourceDomain: number;
  readonly txHash: string;
  readonly count?: number;
  readonly timeoutMs?: number;
  readonly everyMs?: number;
};

export class IrisRequestError extends TaggedError("IrisRequestError")<{
  url: string;
  message: string;
  cause: unknown;
}> {}

export class IrisTimeoutError extends TaggedError("IrisTimeoutError")<{
  sourceDomain: number;
  txHash: string;
  timeoutMs: number;
  lastAnswer: string;
  message: string;
}> {}

type Answer = {
  readonly http: number;
  readonly messages: ReadonlyArray<IrisMessage> | undefined;
};

type Poll =
  | { readonly status: "waiting"; readonly summary: string }
  | { readonly status: "attested"; readonly messages: ReadonlyArray<AttestedMessage> };

const THIRTY_MINUTES = 30 * 60_000;
const FIVE_SECONDS = 5000;

export function irisMessagesUrl(sourceDomain: number, txHash: string): string {
  const hash = txHash.toLowerCase().replace(/^0x/, "");
  const query = sourceDomain === STELLAR_TESTNET.domain ? hash : `0x${hash}`;
  return `${IRIS_SANDBOX}/v2/messages/${sourceDomain}?transactionHash=${query}`;
}

export async function waitForAttestation(
  deps: IrisDeps,
  {
    sourceDomain,
    txHash,
    count = 1,
    timeoutMs = THIRTY_MINUTES,
    everyMs = FIVE_SECONDS,
  }: AttestationRequest,
): Promise<Result<ReadonlyArray<AttestedMessage>, IrisTimeoutError | MalformedCctpMessageError>> {
  const url = irisMessagesUrl(sourceDomain, txHash);
  const deadline = deps.now() + timeoutMs;
  for (;;) {
    const asked = await ask(deps, url);
    const poll = asked.isOk()
      ? readAnswer(asked.value, count)
      : Result.ok<Poll>({ status: "waiting", summary: asked.error.message });
    if (poll.isErr()) {
      return poll;
    }
    if (poll.value.status === "attested") {
      return Result.ok(poll.value.messages);
    }
    if (deps.now() >= deadline) {
      return Result.err(
        new IrisTimeoutError({
          sourceDomain,
          txHash,
          timeoutMs,
          lastAnswer: poll.value.summary,
          message: `Circle Iris didn't attest ${txHash} from domain ${sourceDomain} within ${timeoutMs / 1000} s. Its last answer was ${poll.value.summary}. Run the step again to keep waiting`,
        }),
      );
    }
    await deps.sleep(everyMs);
  }
}

function ask(deps: IrisDeps, url: string): Promise<Result<Answer, IrisRequestError>> {
  return Result.tryPromise({
    try: async () => {
      const response = await deps.fetch(url);
      const text = await response.text();
      return { http: response.status, messages: parseMessages(text) };
    },
    catch: (cause) =>
      new IrisRequestError({
        url,
        message: `Circle Iris didn't answer ${url}: ${cause instanceof Error ? cause.message : String(cause)}`,
        cause,
      }),
  });
}

function readAnswer(
  { http, messages }: Answer,
  count: number,
): Result<Poll, MalformedCctpMessageError> {
  if (http !== 200 || messages === undefined || messages.length === 0) {
    return Result.ok({ status: "waiting", summary: `HTTP ${http}` });
  }
  if (messages.length < count) {
    return Result.ok({ status: "waiting", summary: `${messages.length} of ${count} messages` });
  }
  if (!messages.every(isComplete)) {
    const pending = messages.find((m) => !isComplete(m));
    return Result.ok({ status: "waiting", summary: `status ${String(pending?.status)}` });
  }
  return Result.all(messages.map(attested)).map((all) => ({
    status: "attested" as const,
    messages: all,
  }));
}

function parseMessages(text: string): ReadonlyArray<IrisMessage> | undefined {
  return Result.try(() => irisMessages(JSON.parse(text))).unwrapOr(undefined);
}

type IrisMessage = {
  readonly status: unknown;
  readonly message: unknown;
  readonly attestation: unknown;
};

type CompleteIrisMessage = {
  readonly status: "complete";
  readonly message: Hex;
  readonly attestation: Hex;
};

function isComplete(m: IrisMessage): m is CompleteIrisMessage {
  return m.status === "complete" && isHex(m.message) && isHex(m.attestation);
}

function attested({
  message,
  attestation,
}: CompleteIrisMessage): Result<AttestedMessage, MalformedCctpMessageError> {
  return parseCctpMessage(message).map((header) => ({ message, attestation, header }));
}

function irisMessages(body: unknown): ReadonlyArray<IrisMessage> | undefined {
  if (typeof body !== "object" || body === null || !("messages" in body)) {
    return undefined;
  }
  const { messages } = body;
  return Array.isArray(messages) && messages.every(isIrisMessage) ? messages : undefined;
}

function isIrisMessage(value: unknown): value is IrisMessage {
  return (
    typeof value === "object" &&
    value !== null &&
    "status" in value &&
    "message" in value &&
    "attestation" in value
  );
}
