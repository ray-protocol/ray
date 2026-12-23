import { StrKey } from "@stellar/stellar-base";
import { Result, TaggedError } from "better-result";
import type { Hex } from "viem";
import { EVM_TESTNETS, STELLAR_TESTNET } from "../chains.ts";
import type { EvmChainName } from "../chains.ts";
import { maxFeeFor } from "../cctp/fees.ts";
import { receivingAddress, stellarReceivingAddress, walletId } from "../wallets.ts";
import { checkBurnToStellar, matchLegMessages } from "./messages.ts";
import { allLegs, legStatus, planLegs, planStellarLeg, splitRequests } from "./plan.ts";
import type {
  EvmLegRequest,
  LegProgress,
  LegRequest,
  Mint,
  StellarLegProgress,
  StellarLegRequest,
} from "./plan.ts";
import type { AttestedMessage } from "../cctp/message.ts";
import { NonceAlreadyUsedError } from "./ports.ts";
import type {
  CctpAttestations,
  EvmChainClient,
  StellarClient,
  TransactionSigner,
} from "./ports.ts";
import { stellarLegOutcome } from "./stellar-leg.ts";

export type WithdrawalRequest = {
  readonly owner: string;
  readonly index: number;
  readonly recipient: string;
  readonly legs: ReadonlyArray<LegRequest>;
};

type Quote = {
  readonly owner: string;
  readonly index: number;
  readonly walletId: string;
  readonly receivingAddress: Hex;
  readonly recipient: string;
  readonly legs: ReadonlyArray<LegProgress>;
  readonly stellarLeg: StellarLegProgress | undefined;
};

export type SignedWithdrawal = {
  readonly signedXdr: string;
  readonly feeBumpXdr: string;
  readonly feeSource: string;
  readonly hash: string;
  readonly ownerXlmBefore: string;
};

export type LandedWithdrawal = SignedWithdrawal & {
  readonly ledger: number;
  readonly ownerXlmAfter: string;
};

export type SubmittedProgress = Quote & {
  readonly stage: "submitted";
  readonly withdrawal: LandedWithdrawal;
};

export type QuotedProgress = Quote & { readonly stage: "quoted" };

export type SignedProgress = Quote & {
  readonly stage: "signed";
  readonly withdrawal: SignedWithdrawal;
};

type LegRun = Pick<SubmittedProgress, "receivingAddress" | "recipient" | "withdrawal">;

export type WithdrawalProgress = QuotedProgress | SignedProgress | SubmittedProgress;

export const WITHDRAWAL_STAGES: ReadonlyArray<WithdrawalProgress["stage"]> = [
  "quoted",
  "signed",
  "submitted",
];

export type StuckLeg = {
  readonly chain: EvmChainName;
  readonly message: string;
  readonly retryable: boolean;
};

export type Relayed = {
  readonly progress: SubmittedProgress;
  readonly stuck: ReadonlyArray<StuckLeg>;
};

export type RunPorts = {
  readonly sign: TransactionSigner;
  readonly save: (progress: WithdrawalProgress) => void;
};

export const QUOTE_SECONDS = 300;

export type WithdrawalServiceDeps = {
  readonly now: () => number;
  readonly chains: Readonly<Record<EvmChainName, EvmChainClient>>;
  readonly stellar: StellarClient;
  readonly attestations: CctpAttestations;
  readonly log: (line: string) => void;
};

export class NoTrustlineError extends TaggedError("NoTrustlineError")<{
  recipient: string;
  message: string;
}> {
  constructor(args: Readonly<{ recipient: string }>) {
    super({
      ...args,
      message: `${args.recipient} has no USDC trustline, so mint_and_forward would fail. Add one first.`,
    });
  }
}

export class NoRayFactoryError extends TaggedError("NoRayFactoryError")<{
  chain: EvmChainName;
  message: string;
}> {}

export class LegStoppedError extends TaggedError("LegStoppedError")<{
  chain: EvmChainName;
  resumeFrom: LegProgress;
  retryable: boolean;
  message: string;
  cause: unknown;
}> {}

const RETRYABLE_CAUSES: ReadonlySet<string> = new Set([
  "EvmRpcError",
  "StellarRpcError",
  "IrisRequestError",
  "IrisTimeoutError",
  "DeliveryRevertedError",
]);

const TRANSIENT_STELLAR_STATUSES: ReadonlySet<string> = new Set([
  "ERROR",
  "TRY_AGAIN_LATER",
  "NOT_FOUND",
]);

const isRetryable = (cause: unknown): boolean =>
  typeof cause === "object" &&
  cause !== null &&
  "_tag" in cause &&
  typeof cause._tag === "string" &&
  (RETRYABLE_CAUSES.has(cause._tag) ||
    (cause._tag === "StellarTransactionError" &&
      "status" in cause &&
      typeof cause.status === "string" &&
      TRANSIENT_STELLAR_STATUSES.has(cause.status)));

const sumOfBalances = (balances: ReadonlyArray<readonly [EvmChainName, bigint]>) => ({
  "base-sepolia": 0n,
  "arbitrum-sepolia": 0n,
  "arc-testnet": 0n,
  ...Object.fromEntries(balances),
});

export function isSameWithdrawal(
  progress: Pick<WithdrawalProgress, "legs" | "recipient" | "stellarLeg">,
  request: { readonly legs: ReadonlyArray<LegRequest>; readonly recipient: string | undefined },
): boolean {
  const { legs, stellarLeg } = progress;
  const shown = new Map<string, string>(
    allLegs(
      legs,
      stellarLeg === undefined
        ? undefined
        : { chain: STELLAR_TESTNET.slug, amount: stellarLeg.amount },
    ).map(({ chain, amount }) => [chain, amount]),
  );
  const asked = new Set(request.legs.map(({ chain }) => chain));
  const sameLegs =
    request.legs.length === 0 ||
    (asked.size === request.legs.length &&
      asked.size === shown.size &&
      request.legs.every(
        (wanted) =>
          shown.has(wanted.chain) &&
          (wanted.amount === undefined || wanted.amount.toString() === shown.get(wanted.chain)),
      ));
  return sameLegs && (request.recipient === undefined || request.recipient === progress.recipient);
}

function stopped(
  leg: LegProgress,
  message: string,
  resumeFrom: LegProgress = leg,
  cause: unknown = undefined,
  retryable: boolean = isRetryable(cause),
): LegStoppedError {
  return new LegStoppedError({ chain: leg.chain, resumeFrom, retryable, message, cause });
}

function stopsLeg(leg: LegProgress) {
  return (error: Readonly<{ message: string }>): LegStoppedError =>
    LegStoppedError.is(error) ? error : stopped(leg, error.message, leg, error);
}

export type WithdrawalService = ReturnType<typeof createWithdrawalService>;

export function createWithdrawalService({
  now,
  chains,
  stellar,
  attestations,
  log,
}: WithdrawalServiceDeps) {
  const quoteLeg = (leg: {
    readonly chain: EvmChainName;
    readonly domain: number;
    readonly amount: bigint;
    readonly balance: bigint;
  }) =>
    Result.gen(async function* () {
      const chain = chains[leg.chain];
      const hasFactory = yield* Result.await(chain.hasRayFactory());
      if (!hasFactory) {
        return Result.err(
          new NoRayFactoryError({
            chain: leg.chain,
            message: `RayFactory has no code on ${chain.chain.name}, so its Leg can't be delivered.`,
          }),
        );
      }
      const feeBps = yield* Result.await(
        attestations.fastTransferFeeBps(leg.domain, STELLAR_TESTNET.cctpDomain),
      );
      return Result.ok<LegProgress>({
        stage: "sending",
        chain: leg.chain,
        domain: leg.domain,
        amount: leg.amount.toString(),
        maxFee: maxFeeFor(leg.amount, feeBps).toString(),
        feeBps,
        balance: leg.balance.toString(),
      });
    });

  const lacksTrustline = (recipient: string) =>
    Result.gen(async function* () {
      if (
        !StrKey.isValidEd25519PublicKey(recipient) &&
        !StrKey.isValidMed25519PublicKey(recipient)
      ) {
        return Result.ok(false);
      }
      const trustline = yield* Result.await(stellar.usdcBalance(recipient));
      return Result.ok(trustline === undefined);
    });

  const planEvmLegs = (receiving: Hex, requests: ReadonlyArray<EvmLegRequest>) =>
    Result.gen(async function* () {
      const balances = yield* Result.all(
        await Promise.all(
          EVM_TESTNETS.map(async ({ slug }) =>
            (await chains[slug].usdcBalance(receiving)).map((balance) => [slug, balance] as const),
          ),
        ),
      );
      const planned = yield* planLegs(sumOfBalances(balances), requests);
      const legs = yield* Result.all(await Promise.all(planned.map(quoteLeg)));
      return Result.ok(legs);
    });

  const planStellar = (holder: string, request: StellarLegRequest) =>
    Result.gen(async function* () {
      const balance = yield* Result.await(stellar.usdcBalance(holder));
      const quoted = yield* planStellarLeg(balance ?? 0n, request);
      return Result.ok<StellarLegProgress>({ ...quoted, stage: "sending" });
    });

  const planQuote = ({ owner, index, recipient, legs: requests }: WithdrawalRequest) =>
    Result.gen(async function* () {
      const id = walletId(owner, index);
      const receiving = receivingAddress(id);
      const split = splitRequests(requests);
      const legs =
        split.evm.kind === "none"
          ? []
          : yield* Result.await(
              planEvmLegs(receiving, split.evm.kind === "every" ? [] : split.evm.legs),
            );
      const stellarLeg =
        split.stellar === undefined
          ? undefined
          : yield* Result.await(planStellar(stellarReceivingAddress(id), split.stellar));
      const noTrustline = yield* Result.await(lacksTrustline(recipient));
      const progress: QuotedProgress = {
        stage: "quoted",
        owner,
        index,
        walletId: id,
        receivingAddress: receiving,
        recipient,
        legs,
        stellarLeg,
      };
      return Result.ok({ progress, noTrustline });
    });

  const quote = async (request: WithdrawalRequest) =>
    (await planQuote(request)).andThen(({ progress, noTrustline }) =>
      noTrustline
        ? Result.err(new NoTrustlineError({ recipient: request.recipient }))
        : Result.ok(progress),
    );

  const buildUnsigned = (progress: QuotedProgress) => {
    const expiresAt = (Math.floor(now() / 1000) + QUOTE_SECONDS) * 1000;
    return stellar
      .buildWithdrawal(
        {
          stellarAmount: BigInt(progress.stellarLeg?.amount ?? "0"),
          owner: progress.owner,
          index: progress.index,
          recipient: progress.recipient,
          legs: progress.legs.map((leg) => ({
            domain: leg.domain,
            amount: BigInt(leg.amount),
            maxFee: BigInt(leg.maxFee),
          })),
        },
        expiresAt / 1000,
      )
      .then((built) => built.map((xdr) => ({ xdr, expiresAt })));
  };

  const signQuote = (progress: QuotedProgress, sign: TransactionSigner) =>
    Result.gen(async function* () {
      log("1. Build the unsigned RayController.withdraw transaction");
      const { xdr: unsignedXdr } = yield* Result.await(buildUnsigned(progress));
      log(`   ${unsignedXdr}`);
      log(`2. The Owner ${progress.owner} signs it`);
      const signedXdr = yield* Result.await(Promise.resolve(sign(unsignedXdr)));
      log(`3. Ray's fee account ${stellar.feeSource} fee-bumps it`);
      const bumped = yield* stellar.feeBump(signedXdr);
      const ownerXlmBefore = yield* Result.await(stellar.xlmBalance(progress.owner));
      return Result.ok<SignedProgress>({
        ...progress,
        stage: "signed",
        withdrawal: {
          signedXdr,
          feeBumpXdr: bumped.xdr,
          feeSource: stellar.feeSource,
          hash: bumped.hash,
          ownerXlmBefore: ownerXlmBefore.toString(),
        },
      });
    });

  const submitSigned = (progress: SignedProgress) =>
    Result.gen(async function* () {
      const { withdrawal } = progress;
      log(`   and submits ${withdrawal.hash}`);
      const found = yield* Result.await(stellar.findTransaction(withdrawal.hash));
      const landed = found ?? (yield* Result.await(stellar.submit(withdrawal.feeBumpXdr)));
      const stellarLeg =
        progress.stellarLeg?.stage === "sending"
          ? yield* stellarLegOutcome(landed.events, {
              hash: landed.hash,
              owner: progress.owner,
              index: progress.index,
              leg: progress.stellarLeg,
            })
          : progress.stellarLeg;
      if (stellarLeg !== undefined) {
        log(`   Stellar Leg ${stellarLeg.stage}`);
      }
      const ownerXlmAfter = yield* Result.await(stellar.xlmBalance(progress.owner));
      return Result.ok<SubmittedProgress>({
        ...progress,
        stellarLeg,
        stage: "submitted",
        withdrawal: {
          ...withdrawal,
          ledger: landed.ledger,
          ownerXlmAfter: ownerXlmAfter.toString(),
        },
      });
    });

  const attest = (progress: SubmittedProgress) =>
    Result.gen(async function* () {
      log(`4. Poll Iris for the ${progress.legs.length} messages from Stellar`);
      const messages = yield* Result.await(
        attestations.waitForAttestation({
          sourceDomain: STELLAR_TESTNET.cctpDomain,
          txHash: progress.withdrawal.hash,
          count: progress.legs.length,
        }),
      );
      const matched = yield* matchLegMessages(progress.legs, messages);
      return Result.ok<SubmittedProgress>({
        ...progress,
        legs: progress.legs.map((leg, at) => {
          const message = matched[at];
          return leg.stage === "sending" && message !== undefined
            ? { ...leg, stage: "attested", message }
            : leg;
        }),
      });
    });

  const recipientUsdc = async (recipient: string): Promise<string | undefined> =>
    (await stellar.usdcBalance(recipient)).match({
      ok: (balance) => (balance ?? 0n).toString(),
      err: (error) => {
        log(`   ${error.message}`);
        return undefined;
      },
    });

  const earlierMint = async (burn: AttestedMessage, fromLedger: number): Promise<Mint> =>
    (await stellar.findMint(burn, fromLedger)).match({
      ok: (found): Mint =>
        found === undefined
          ? { receivedEarlier: true }
          : { hash: found.hash, ledger: found.ledger },
      err: (error): Mint => {
        log(`   ${error.message}`);
        return { receivedEarlier: true };
      },
    });

  const advanceLeg = async (
    run: LegRun,
    leg: LegProgress,
  ): Promise<Result<LegProgress, LegStoppedError>> => {
    const evm = chains[leg.chain];
    const label = evm.chain.name;
    const say = (line: string) => log(`   [${label}] ${line}`);
    switch (leg.stage) {
      case "sending":
        return Result.err(
          stopped(
            leg,
            `${label}: Iris hasn't attested this Leg's message yet`,
            leg,
            undefined,
            true,
          ),
        );
      case "attested": {
        say(`receiveMessage for nonce ${leg.message.header.nonce} from ${evm.relayer}`);
        const delivered = await evm.isDelivered(leg.message);
        if (delivered.isOk() && delivered.value) {
          return Result.err(
            stopped(
              leg,
              `${label}: message ${leg.message.header.nonce} was already delivered. Find that receiveMessage transaction and save it in the saved Withdrawal.`,
            ),
          );
        }
        return (await delivered.andThenAsync(() => evm.deliver(leg.message)))
          .map((hash): LegProgress => ({
            ...leg,
            stage: "delivered",
            delivery: { hash, relayer: evm.relayer },
          }))
          .mapError(stopsLeg(leg));
      }
      case "delivered": {
        const outcome = await evm.legOutcome(leg.delivery.hash, run.receivingAddress);
        if (outcome.isErr() && outcome.error._tag === "DeliveryRevertedError") {
          return Result.err(
            stopped(leg, outcome.error.message, { ...leg, stage: "attested" }, outcome.error),
          );
        }
        if (outcome.isErr()) {
          return Result.err(stopsLeg(leg)(outcome.error));
        }
        say(`${leg.delivery.hash}: Leg ${outcome.value.status}`);
        if (outcome.value.status === "burned") {
          return Result.ok({ ...leg, stage: "burned" });
        }
        const { amount, balance } = outcome.value;
        const nonceUsed = await evm.isDelivered(leg.message);
        if (nonceUsed.isOk() && !nonceUsed.value) {
          return Result.err(
            stopped(
              leg,
              `${label}: the Leg failed, but message ${leg.message.header.nonce} isn't marked as used`,
            ),
          );
        }
        return (await nonceUsed.andThenAsync(() => evm.redelivery(leg.message)))
          .mapError(stopsLeg(leg))
          .andThen((redelivery) =>
            redelivery.status === "refused"
              ? Result.ok<LegProgress>({
                  ...leg,
                  stage: "failed",
                  failure: {
                    amount: amount.toString(),
                    balance: balance.toString(),
                    redeliveryRefused: redelivery.reason,
                  },
                })
              : Result.err(
                  stopped(
                    leg,
                    `${label}: the Leg failed, but MessageTransmitterV2 would still take message ${leg.message.header.nonce} again`,
                  ),
                ),
          );
      }
      case "burned": {
        say("poll Iris for the burn");
        return (
          await attestations.waitForAttestation({
            sourceDomain: leg.domain,
            txHash: leg.delivery.hash,
          })
        )
          .andThen(([burn]) =>
            burn === undefined
              ? Result.err(stopped(leg, `${label}: Iris attested no burn for ${leg.delivery.hash}`))
              : checkBurnToStellar(burn),
          )
          .map((burn): LegProgress => ({ ...leg, stage: "burnAttested", burn }))
          .mapError(stopsLeg(leg));
      }
      case "burnAttested": {
        say("call mint_and_forward");
        const before = await recipientUsdc(run.recipient);
        const sent = await stellar.mintAndForward(leg.burn);
        if (sent.isErr() && NonceAlreadyUsedError.is(sent.error)) {
          say(sent.error.message);
          const mint = await earlierMint(leg.burn, run.withdrawal.ledger);
          return Result.ok({ ...leg, stage: "minted", mint });
        }
        if (sent.isErr()) {
          return Result.err(stopsLeg(leg)(sent.error));
        }
        const after = await recipientUsdc(run.recipient);
        return Result.ok({
          ...leg,
          stage: "minted",
          mint: {
            hash: sent.value.hash,
            ledger: sent.value.ledger,
            recipientUsdcBefore: before,
            recipientUsdcAfter: after,
          },
        });
      }
      case "minted":
      case "failed":
        return Result.ok(leg);
      default: {
        const unreachable: never = leg;
        return unreachable;
      }
    }
  };

  const relayLeg = async (
    run: LegRun,
    leg: LegProgress,
    update: (leg: LegProgress) => void,
  ): Promise<StuckLeg | undefined> => {
    if (legStatus(leg) !== "Sending") {
      return undefined;
    }
    const next = await advanceLeg(run, leg);
    if (next.isErr()) {
      update(next.error.resumeFrom);
      const { chain, message, retryable } = next.error;
      return { chain, message, retryable };
    }
    update(next.value);
    return relayLeg(run, next.value, update);
  };

  const relay = async (submitted: SubmittedProgress, save: RunPorts["save"]): Promise<Relayed> => {
    let latest = submitted;
    const stuck = await Promise.all(
      submitted.legs.map((leg, at) =>
        relayLeg(submitted, leg, (next) => {
          latest = { ...latest, legs: latest.legs.with(at, next) };
          save(latest);
        }),
      ),
    );
    return {
      progress: latest,
      stuck: stuck.flatMap((leg) => (leg === undefined ? [] : [leg])),
    };
  };

  const carry = (progress: SignedProgress | SubmittedProgress, save: RunPorts["save"]) =>
    Result.gen(async function* () {
      let current: SignedProgress | SubmittedProgress = progress;
      if (current.stage === "signed") {
        current = yield* Result.await(submitSigned(current));
        save(current);
      }
      if (current.legs.some((leg) => leg.stage === "sending")) {
        current = yield* Result.await(attest(current));
        save(current);
      }
      return Result.ok(await relay(current, save));
    });

  const run = (progress: WithdrawalProgress, { sign, save }: RunPorts) =>
    Result.gen(async function* () {
      const signed =
        progress.stage === "quoted" ? yield* Result.await(signQuote(progress, sign)) : progress;
      if (signed !== progress) {
        save(signed);
      }
      return Result.ok(yield* Result.await(carry(signed, save)));
    });

  return { quote, planQuote, buildUnsigned, run, carry, submitSigned };
}
