import { StrKey } from "@stellar/stellar-base";
import { Result } from "better-result";
import { STELLAR_TESTNET } from "../chains.ts";
import type { Database, DatabaseError } from "../database.ts";
import {
  UNIFIED_WALLETS_PER_OWNER,
  receivingAddress,
  stellarReceivingAddress,
  walletId,
} from "../wallets.ts";
import { QUOTE_SECONDS, createWithdrawalService } from "../withdrawals/withdrawals.ts";
import type {
  SignedProgress,
  SubmittedProgress,
  WithdrawalProgress,
  WithdrawalService,
  WithdrawalRequest,
  WithdrawalServiceDeps,
} from "../withdrawals/withdrawals.ts";
import { legStatus, stellarLegStatus } from "../withdrawals/plan.ts";
import type { LegProgress, StellarLegProgress } from "../withdrawals/plan.ts";
import { NotAWithdrawalError } from "../withdrawals/ports.ts";
import type { InspectedWithdrawal, StellarLeg } from "../withdrawals/ports.ts";
import {
  DailyLimitError,
  InvalidRecipientError,
  InvalidWalletError,
  OtherOwnerError,
  QuoteLapsedError,
  QuoteTooLongError,
  UnknownLegDomainError,
  WITHDRAWALS_PER_WALLET_PER_DAY,
  WithdrawalNotFoundError,
} from "./errors.ts";
import { DAY_MS, createWithdrawalStore } from "./store.ts";
import { chainOfDomain, quotedLeg, quotedStellarLeg, withdrawalView } from "./views.ts";
import type { QuoteView, QuoteWarning, WithdrawalView } from "./views.ts";

const CLOCK_SKEW_MS = 30_000;
const RETRY_BASE_MS = 2000;
const RETRY_MAX_MS = 60_000;
export const MAX_RUNS_WITHOUT_PROGRESS = 20;

const NEXT_TRY_TAGS: ReadonlySet<string> = new Set([
  "StellarRpcError",
  "IrisTimeoutError",
  "IrisRequestError",
]);

const retryDelay = (runsWithoutProgress: number): number =>
  Math.min(RETRY_BASE_MS * 2 ** Math.max(runsWithoutProgress - 1, 0), RETRY_MAX_MS);

const shape = (progress: SignedProgress | SubmittedProgress): string =>
  `${progress.stage}:${progress.legs.map((leg) => leg.stage).join(",")}`;

type CarryError =
  Awaited<ReturnType<WithdrawalService["carry"]>> extends Result<unknown, infer E> ? E : never;

const UNSETTLED_STATUSES: ReadonlySet<string> = new Set(["TRY_AGAIN_LATER", "NOT_FOUND"]);

const isUnsettled = (error: Readonly<CarryError>): boolean =>
  error._tag === "StellarTransactionError" && UNSETTLED_STATUSES.has(error.status);

const isTryAgain = (error: Readonly<CarryError>): boolean =>
  NEXT_TRY_TAGS.has(error._tag) || isUnsettled(error);

const isRejectedByStellar = (error: Readonly<CarryError>): boolean =>
  error._tag === "StellarTransactionError" && !isUnsettled(error);
const HISTORY_LENGTH = 20;

export type RelayerServiceDeps = WithdrawalServiceDeps & { readonly db: Database };

export type RelayerService = ReturnType<typeof createRelayerService>;

const NOT_A_RECIPIENT: ReadonlySet<string> = new Set([
  STELLAR_TESTNET.usdc,
  STELLAR_TESTNET.cctpForwarder,
]);

export const isWithdrawalRecipient = (recipient: string): boolean =>
  !NOT_A_RECIPIENT.has(recipient) &&
  (StrKey.isValidEd25519PublicKey(recipient) ||
    StrKey.isValidContract(recipient) ||
    StrKey.isValidMed25519PublicKey(recipient));

function checkWallet(owner: string, index: number): Result<void, InvalidWalletError> {
  if (!StrKey.isValidEd25519PublicKey(owner)) {
    return Result.err(new InvalidWalletError({ owner, index, reason: "owner" }));
  }
  return Number.isInteger(index) && index >= 0 && index < UNIFIED_WALLETS_PER_OWNER
    ? Result.ok(undefined)
    : Result.err(new InvalidWalletError({ owner, index, reason: "index" }));
}

function sendingLeg({
  domain,
  amount,
  maxFee,
}: StellarLeg): Result<LegProgress, UnknownLegDomainError> {
  const chain = chainOfDomain(domain);
  return chain === undefined
    ? Result.err(new UnknownLegDomainError({ domain }))
    : Result.ok({
        stage: "sending",
        chain,
        domain,
        amount: amount.toString(),
        maxFee: maxFee.toString(),
      });
}

function stellarLegOf(
  call: InspectedWithdrawal,
): Result<StellarLegProgress | undefined, NotAWithdrawalError> {
  if (call.stellarAmount < 0n) {
    return Result.err(
      new NotAWithdrawalError({
        reason: "a RayController.withdraw call can't move a Stellar amount under 0",
      }),
    );
  }
  if (call.stellarAmount === 0n) {
    return call.legs.length > 0
      ? Result.ok(undefined)
      : Result.err(
          new NotAWithdrawalError({
            reason: "a RayController.withdraw call must have a Stellar amount or an EVM Leg",
          }),
        );
  }
  return Result.ok({ stage: "sending", amount: call.stellarAmount.toString() });
}

const isEnded = (progress: SignedProgress | SubmittedProgress): boolean =>
  progress.stage === "submitted" &&
  progress.legs.every((leg) => legStatus(leg) !== "Sending") &&
  (progress.stellarLeg === undefined || stellarLegStatus(progress.stellarLeg) !== "Sending");

function noteFor(
  messages: ReadonlyArray<string>,
  gaveUp: boolean,
  retrying: boolean,
): string | undefined {
  if (messages.length === 0) {
    return undefined;
  }
  const said = messages.join(" ");
  if (gaveUp) {
    return `Ray stopped trying after ${MAX_RUNS_WITHOUT_PROGRESS} runs with no progress. ${said} Anyone can finish this Withdrawal: deliver the Circle messages and call mint_and_forward.`;
  }
  return retrying ? said : `${said} Ray won't retry this on its own.`;
}

export function createRelayerService(deps: RelayerServiceDeps) {
  const { db, now } = deps;
  const withdrawals = createWithdrawalService(deps);
  const store = createWithdrawalStore(db);

  const checkDailyLimit = (owner: string, index: number) =>
    Result.gen(async function* () {
      const recent = yield* Result.await(store.countSince(owner, index, now() - DAY_MS));
      return recent < WITHDRAWALS_PER_WALLET_PER_DAY
        ? Result.ok(undefined)
        : Result.err(new DailyLimitError({ owner, index }));
    });

  const quote = (request: WithdrawalRequest) =>
    Result.gen(async function* () {
      yield* checkWallet(request.owner, request.index);
      if (!isWithdrawalRecipient(request.recipient)) {
        return Result.err(new InvalidRecipientError({ recipient: request.recipient }));
      }
      yield* Result.await(checkDailyLimit(request.owner, request.index));
      const { progress, noTrustline } = yield* Result.await(withdrawals.planQuote(request));
      const { xdr, expiresAt } = yield* Result.await(withdrawals.buildUnsigned(progress));
      const warnings: ReadonlyArray<QuoteWarning> = noTrustline
        ? [
            {
              kind: "noUsdcTrustline",
              recipient: progress.recipient,
              message: `${progress.recipient} has no USDC trustline. The USDC can't arrive there until that account adds one.`,
            },
          ]
        : [];
      return Result.ok<QuoteView>({
        owner: progress.owner,
        index: progress.index,
        walletId: progress.walletId,
        receivingAddress: progress.receivingAddress,
        stellarReceivingAddress: stellarReceivingAddress(progress.walletId),
        recipient: progress.recipient,
        transaction: xdr,
        expiresAt,
        legs: progress.legs.map(quotedLeg),
        stellarLeg:
          progress.stellarLeg === undefined ? undefined : quotedStellarLeg(progress.stellarLeg),
        warnings,
      });
    });

  const submit = (signedXdr: string) =>
    Result.gen(async function* () {
      const call = yield* deps.stellar.inspectWithdrawal(signedXdr);
      yield* checkWallet(call.owner, call.index);
      if (!isWithdrawalRecipient(call.recipient)) {
        return Result.err(new InvalidRecipientError({ recipient: call.recipient }));
      }
      const stellarLeg = yield* stellarLegOf(call);
      const legs = yield* Result.all(call.legs.map(sendingLeg));
      const bumped = yield* deps.stellar.feeBump(signedXdr);
      const known = yield* Result.await(store.find(bumped.hash));
      if (known !== undefined) {
        return Result.ok(withdrawalView(known));
      }
      const at = now();
      const expiresAt = call.expiresAt * 1000;
      if (expiresAt <= at) {
        return Result.err(new QuoteLapsedError({ expiresAt }));
      }
      if (expiresAt > at + QUOTE_SECONDS * 1000 + CLOCK_SKEW_MS) {
        return Result.err(new QuoteTooLongError({ expiresAt }));
      }
      yield* Result.await(deps.stellar.simulateWithdrawal(signedXdr));
      const ownerXlmBefore = yield* Result.await(deps.stellar.xlmBalance(call.owner));
      const id = walletId(call.owner, call.index);
      const progress: SignedProgress = {
        stage: "signed",
        owner: call.owner,
        index: call.index,
        walletId: id,
        receivingAddress: receivingAddress(id),
        recipient: call.recipient,
        legs,
        stellarLeg,
        withdrawal: {
          signedXdr,
          feeBumpXdr: bumped.xdr,
          feeSource: deps.stellar.feeSource,
          hash: bumped.hash,
          ownerXlmBefore: ownerXlmBefore.toString(),
        },
      };
      yield* Result.await(
        store.insertWithin(WITHDRAWALS_PER_WALLET_PER_DAY, at - DAY_MS, {
          id: bumped.hash,
          owner: call.owner,
          index: call.index,
          createdAt: at,
          progress,
        }),
      );
      const saved = yield* Result.await(store.find(bumped.hash));
      return saved === undefined
        ? Result.err(new DailyLimitError({ owner: call.owner, index: call.index }))
        : Result.ok(withdrawalView(saved));
    });

  const status = (id: string) =>
    Result.gen(async function* () {
      const found = yield* Result.await(store.find(id));
      return found === undefined
        ? Result.err(new WithdrawalNotFoundError({ id }))
        : Result.ok<WithdrawalView>(withdrawalView(found));
    });

  const submitFor = (owner: string, signedXdr: string) =>
    Result.gen(async function* () {
      const call = yield* deps.stellar.inspectWithdrawal(signedXdr);
      if (call.owner !== owner) {
        return Result.err(new OtherOwnerError({ owner: call.owner, sessionOwner: owner }));
      }
      return Result.ok(yield* Result.await(submit(signedXdr)));
    });

  const statusFor = (owner: string, id: string) =>
    Result.gen(async function* () {
      const found = yield* Result.await(status(id));
      return found.owner === owner
        ? Result.ok(found)
        : Result.err(new WithdrawalNotFoundError({ id }));
    });

  const history = (owner: string, index: number) =>
    Result.gen(async function* () {
      yield* checkWallet(owner, index);
      const recent = yield* Result.await(store.recent(owner, index, HISTORY_LENGTH));
      return Result.ok<ReadonlyArray<WithdrawalView>>(recent.map(withdrawalView));
    });

  const advance = (id: string) =>
    Result.gen(async function* () {
      const found = yield* Result.await(store.find(id));
      if (found === undefined) {
        return Result.err(new WithdrawalNotFoundError({ id }));
      }
      const { progress, attempts } = found;
      const over = found.rejected !== undefined || isEnded(progress);
      if (over) {
        return Result.ok({ view: withdrawalView(found), retryAfterMs: undefined });
      }
      let saving: Promise<Result<void, DatabaseError>> = Promise.resolve(Result.ok(undefined));
      let latestSaved: SignedProgress | SubmittedProgress = progress;
      const saveProgress = (next: WithdrawalProgress) => {
        if (next.stage !== "quoted") {
          latestSaved = next;
        }
        saving = saving.then((previous) =>
          previous.isErr()
            ? previous
            : next.stage === "quoted"
              ? Promise.resolve(Result.ok(undefined))
              : store.save(id, {
                  progress: next,
                  attempts,
                  stopped: found.stopped,
                  rejected: undefined,
                }),
        );
      };
      const carried = await withdrawals.carry(progress, saveProgress);
      yield* Result.await(saving);
      const outcome = carried.match({
        ok: ({ progress: next, stuck }) => ({
          progress: next,
          rejected: undefined,
          messages: stuck.map(({ message }) => message),
          retry: stuck.some(({ retryable }) => retryable),
        }),
        err: (error) => ({
          progress: latestSaved,
          rejected: isRejectedByStellar(error) ? error.message : undefined,
          messages: [error.message],
          retry: isTryAgain(error),
        }),
      });
      const progressed = shape(outcome.progress) !== shape(progress);
      const runsWithoutProgress = progressed ? 0 : attempts + 1;
      const gaveUp = outcome.retry && runsWithoutProgress >= MAX_RUNS_WITHOUT_PROGRESS;
      const retryAfterMs = outcome.retry && !gaveUp ? retryDelay(runsWithoutProgress) : undefined;
      const stopped = noteFor(outcome.messages, gaveUp, outcome.retry);
      yield* Result.await(
        store.save(id, {
          progress: outcome.progress,
          attempts: runsWithoutProgress,
          stopped,
          rejected: outcome.rejected,
        }),
      );
      return Result.ok({
        view: withdrawalView({
          id,
          createdAt: found.createdAt,
          progress: outcome.progress,
          stopped,
          rejected: outcome.rejected,
        }),
        retryAfterMs,
      });
    });

  return { quote, submit, submitFor, status, statusFor, history, advance };
}
