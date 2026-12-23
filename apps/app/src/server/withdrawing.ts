import { parseQuoteRequest, parseSubmitRequest } from "@rayprotocol/core/relayer";
import type { QuoteView, RelayerService, WithdrawalView } from "@rayprotocol/core/relayer";
import { Result } from "better-result";
import { ServerError, toWire } from "@/lib/wire";
import type { Wire } from "@/lib/wire";

export type WithdrawingDeps = {
  readonly relayer: RelayerService;
  readonly schedule: (id: string) => Promise<void>;
};

type Failure = { readonly _tag: string; readonly message: string };

const SESSION_ENDED = "Your session ended. Sign in again.";

const SHOWN: ReadonlySet<string> = new Set([
  "ServerError",
  "BadRequestError",
  "InvalidWalletError",
  "InvalidRecipientError",
  "NothingToWithdrawError",
  "LegAmountError",
  "NoRayFactoryError",
  "NotAWithdrawalError",
  "TransactionXdrError",
  "QuoteTooLongError",
  "QuoteLapsedError",
  "UnknownLegDomainError",
  "WithdrawalSimulationError",
  "WithdrawalArgumentError",
  "DailyLimitError",
  "WithdrawalNotFoundError",
  "OtherOwnerError",
]);

const UPSTREAM: ReadonlySet<string> = new Set([
  "EvmRpcError",
  "StellarRpcError",
  "StellarTransactionError",
  "IrisFeeRequestError",
  "NoFastTransferTierError",
]);

function shown(error: Readonly<Failure>): ServerError {
  if (SHOWN.has(error._tag)) {
    return new ServerError({ message: error.message });
  }
  console.error(error);
  return new ServerError({
    message: UPSTREAM.has(error._tag)
      ? "Ray couldn’t reach Stellar, Circle or the chain. Nothing was sent. Try again."
      : "Ray couldn’t finish this request. Try again.",
  });
}

const answer = <T>(result: Result<T, Failure>): Wire<T> => toWire(result.mapError(shown));

const signedIn = (session: string | undefined): Result<string, ServerError> =>
  session === undefined
    ? Result.err(new ServerError({ message: SESSION_ENDED }))
    : Result.ok(session);

const isObject = (value: unknown): value is object =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const idIn = (input: unknown): Result<string, ServerError> =>
  isObject(input) && "id" in input && typeof input.id === "string" && input.id !== ""
    ? Result.ok(input.id)
    : Result.err(new ServerError({ message: "A Withdrawal’s ID is the hash of its transaction." }));

const indexIn = (input: unknown): Result<number, ServerError> =>
  isObject(input) &&
  "index" in input &&
  typeof input.index === "number" &&
  Number.isInteger(input.index)
    ? Result.ok(input.index)
    : Result.err(
        new ServerError({ message: "A Unified Wallet number is a whole number from 0 to 2." }),
      );

const started = async (
  deps: Readonly<WithdrawingDeps>,
  view: Readonly<WithdrawalView>,
): Promise<Result<WithdrawalView, ServerError>> =>
  (
    await Result.tryPromise({
      try: () => deps.schedule(view.id),
      catch: (cause) => {
        console.error(cause);
        return new ServerError({
          message: "Ray saved this Withdrawal but couldn’t start it. Sign and withdraw again.",
        });
      },
    })
  ).map(() => view);

export async function quoteWithdrawal(
  deps: Readonly<WithdrawingDeps>,
  session: string | undefined,
  input: unknown,
): Promise<Wire<QuoteView>> {
  return answer(
    await signedIn(session)
      .andThen((owner) => parseQuoteRequest(isObject(input) ? { ...input, owner } : input))
      .andThenAsync((request) => deps.relayer.quote(request)),
  );
}

export async function submitWithdrawal(
  deps: Readonly<WithdrawingDeps>,
  session: string | undefined,
  input: unknown,
): Promise<Wire<WithdrawalView>> {
  return answer(
    await (
      await Result.all([signedIn(session), parseSubmitRequest(input)]).andThenAsync(
        ([owner, transaction]) => deps.relayer.submitFor(owner, transaction),
      )
    ).andThenAsync((view) => started(deps, view)),
  );
}

export async function withdrawalStatus(
  deps: Readonly<WithdrawingDeps>,
  session: string | undefined,
  input: unknown,
): Promise<Wire<WithdrawalView>> {
  return answer(
    await Result.all([signedIn(session), idIn(input)]).andThenAsync(([owner, id]) =>
      deps.relayer.statusFor(owner, id),
    ),
  );
}

export async function withdrawalHistory(
  deps: Readonly<WithdrawingDeps>,
  session: string | undefined,
  input: unknown,
): Promise<Wire<ReadonlyArray<WithdrawalView>>> {
  return answer(
    await Result.all([signedIn(session), indexIn(input)]).andThenAsync(([owner, index]) =>
      deps.relayer.history(owner, index),
    ),
  );
}
