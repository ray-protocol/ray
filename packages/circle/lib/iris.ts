import { parseCctpMessage } from "@rayprotocol/core/cctp";
import type { AttestedMessage, MalformedCctpMessageError } from "@rayprotocol/core/cctp";
import { STELLAR_TESTNET } from "@rayprotocol/core/chains";
import {
  IrisFeeRequestError,
  IrisRequestError,
  IrisTimeoutError,
  NoFastTransferTierError,
} from "@rayprotocol/core/withdrawals";
import type { AttestationRequest, CctpAttestations } from "@rayprotocol/core/withdrawals";
import { Result } from "better-result";
import { isHex } from "viem";
import type { Hex } from "viem";

export const IRIS_SANDBOX = "https://iris-api-sandbox.circle.com";

export type IrisDeps = {
  readonly fetch?: (url: string) => Promise<Response>;
  readonly sleep: (ms: number) => Promise<void>;
  readonly now: () => number;
  readonly baseUrl?: string;
  readonly timeoutMs?: number;
};

type Answer = {
  readonly http: number;
  readonly messages: ReadonlyArray<IrisMessage> | undefined;
};

type Poll =
  | { readonly status: "waiting"; readonly summary: string }
  | { readonly status: "attested"; readonly messages: ReadonlyArray<AttestedMessage> };

const THIRTY_MINUTES = 30 * 60_000;
const FIVE_SECONDS = 5000;

function irisMessagesUrl(baseUrl: string, sourceDomain: number, txHash: string): string {
  const hash = txHash.toLowerCase().replace(/^0x/, "");
  const query = sourceDomain === STELLAR_TESTNET.cctpDomain ? hash : `0x${hash}`;
  return `${baseUrl}/v2/messages/${sourceDomain}?transactionHash=${query}`;
}

async function waitForAttestation(
  deps: IrisDeps,
  {
    sourceDomain,
    txHash,
    count = 1,
    timeoutMs = deps.timeoutMs ?? THIRTY_MINUTES,
    everyMs = FIVE_SECONDS,
  }: AttestationRequest,
): Promise<Result<ReadonlyArray<AttestedMessage>, IrisTimeoutError | MalformedCctpMessageError>> {
  const url = irisMessagesUrl(deps.baseUrl ?? IRIS_SANDBOX, sourceDomain, txHash);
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
      const response = await (deps.fetch ?? fetch)(url);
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

type FeeTier = { readonly finalityThreshold: number; readonly minimumFee: number };

const FAST_TRANSFER = 1000;

async function fastTransferFeeBps(
  deps: IrisDeps,
  sourceDomain: number,
  destinationDomain: number,
): Promise<Result<number, IrisFeeRequestError | NoFastTransferTierError>> {
  const tiers = await Result.tryPromise({
    try: async () => {
      const response = await (deps.fetch ?? fetch)(
        `${deps.baseUrl ?? IRIS_SANDBOX}/v2/burn/USDC/fees/${sourceDomain}/${destinationDomain}`,
      );
      const body: unknown = await response.json();
      return body;
    },
    catch: (cause) =>
      new IrisFeeRequestError({
        sourceDomain,
        destinationDomain,
        message: `Circle Iris didn't answer for the fee from domain ${sourceDomain} to ${destinationDomain}. Nothing was signed; run again`,
        cause,
      }),
  });
  return tiers.andThen((body) => {
    const fast = Array.isArray(body)
      ? body.filter(isFeeTier).find((tier) => tier.finalityThreshold === FAST_TRANSFER)
      : undefined;
    if (fast === undefined) {
      return Result.err(
        new NoFastTransferTierError({
          sourceDomain,
          destinationDomain,
          answer: JSON.stringify(body),
          message: `Circle Iris lists no Fast Transfer fee from domain ${sourceDomain} to ${destinationDomain}, so no max fee can be quoted. Nothing was signed`,
        }),
      );
    }
    return Result.ok(fast.minimumFee);
  });
}

function isFeeTier(value: unknown): value is FeeTier {
  return (
    typeof value === "object" &&
    value !== null &&
    "finalityThreshold" in value &&
    typeof value.finalityThreshold === "number" &&
    "minimumFee" in value &&
    typeof value.minimumFee === "number"
  );
}

export function createIris(deps: IrisDeps): CctpAttestations {
  return {
    fastTransferFeeBps: (sourceDomain, destinationDomain) =>
      fastTransferFeeBps(deps, sourceDomain, destinationDomain),
    waitForAttestation: (request: AttestationRequest) => waitForAttestation(deps, request),
  };
}
