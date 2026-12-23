import { parseQuoteRequest, parseSubmitRequest } from "@rayprotocol/core/relayer";
import type { QuoteView, RelayerService, WithdrawalView } from "@rayprotocol/core/relayer";
import { Result } from "better-result";
import { ServerError, toWire } from "@/lib/wire";
import type { Wire } from "@/lib/wire";
import { isObject, walletIndexIn } from "./input.ts";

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

const idIn = (input: unknown): Result<string, ServerError> =>
  isObject(input) && "id" in input && typeof input.id === "string" && input.id !== ""
    ? Result.ok(input.id)
    : Result.err(
        new ServerError({
          message: "Ray didn’t get a Withdrawal ID. Open the Withdrawal from your list again.",
        }),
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
    await Result.gen(async function* () {
      const owner = yield* signedIn(session);
      const request = yield* parseQuoteRequest(isObject(input) ? { ...input, owner } : input);
      return Result.ok(yield* Result.await(deps.relayer.quote(request)));
    }),
  );
}

export async function submitWithdrawal(
  deps: Readonly<WithdrawingDeps>,
  session: string | undefined,
  input: unknown,
): Promise<Wire<WithdrawalView>> {
  return answer(
    await Result.gen(async function* () {
      const [owner, transaction] = yield* Result.all([
        signedIn(session),
        parseSubmitRequest(input),
      ]);
      const view = yield* Result.await(deps.relayer.submitFor(owner, transaction));
      return Result.ok(yield* Result.await(started(deps, view)));
    }),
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
    await Result.all([signedIn(session), walletIndexIn(input)]).andThenAsync(([owner, index]) =>
      deps.relayer.history(owner, index),
    ),
  );
}
