import { Result, TaggedError } from "better-result";
import { isHex } from "viem";
import type { Hex } from "viem";
import { parseCctpMessage } from "./cctp.ts";
import type { CctpMessage, MalformedCctpMessageError } from "./cctp.ts";
import { IRIS_SANDBOX, STELLAR_TESTNET } from "./testnet.ts";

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
  readonly timeoutMs?: number;
  readonly everyMs?: number;
};

export class IrisTimeoutError extends TaggedError("IrisTimeoutError")<{
  sourceDomain: number;
  txHash: string;
  timeoutMs: number;
  lastAnswer: string;
  message: string;
}> {}

type Answer = { readonly http: number; readonly body: unknown };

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
  { sourceDomain, txHash, timeoutMs = THIRTY_MINUTES, everyMs = FIVE_SECONDS }: AttestationRequest,
): Promise<Result<ReadonlyArray<AttestedMessage>, IrisTimeoutError | MalformedCctpMessageError>> {
  const url = irisMessagesUrl(sourceDomain, txHash);
  const deadline = deps.now() + timeoutMs;
  for (;;) {
    const poll = readAnswer(await ask(deps, url));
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

async function ask(deps: IrisDeps, url: string): Promise<Answer | undefined> {
  const answer = await Result.tryPromise(async () => {
    const response = await deps.fetch(url);
    const body: unknown = await response.json().catch(() => undefined);
    return { http: response.status, body };
  });
  return answer.unwrapOr(undefined);
}

function readAnswer(answer: Answer | undefined): Result<Poll, MalformedCctpMessageError> {
  if (answer === undefined) {
    return Result.ok({ status: "waiting", summary: "a network error" });
  }
  const messages = irisMessages(answer.body);
  if (answer.http !== 200 || messages === undefined || messages.length === 0) {
    return Result.ok({ status: "waiting", summary: `HTTP ${answer.http}` });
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
