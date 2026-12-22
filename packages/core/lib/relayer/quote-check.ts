import type { Transaction } from "@stellar/stellar-base";
import { Address, TransactionBuilder, scValToNative } from "@stellar/stellar-base";
import { Result, TaggedError } from "better-result";
import { STELLAR_TESTNET } from "../chains.ts";
import type { QuoteView } from "./views.ts";

export class QuoteMismatchError extends TaggedError("QuoteMismatchError")<{
  reason: string;
  message: string;
}> {
  constructor(args: Readonly<{ reason: string }>) {
    super({
      ...args,
      message: `The transaction from the Relayer ${args.reason}, so it was not sent to your wallet. Ask for a new quote.`,
    });
  }
}

type Call = {
  readonly owner: string;
  readonly index: number;
  readonly recipient: string;
  readonly stellarAmount: bigint;
  readonly legs: ReadonlyArray<{ domain: number; amount: bigint; max_fee: bigint }>;
};

const WITHDRAW_ARGUMENTS = 5;

const mismatch = (reason: string) => Result.err(new QuoteMismatchError({ reason }));

const isLeg = (value: unknown): value is Call["legs"][number] =>
  typeof value === "object" &&
  value !== null &&
  "amount" in value &&
  typeof value.amount === "bigint" &&
  "domain" in value &&
  typeof value.domain === "number" &&
  "max_fee" in value &&
  typeof value.max_fee === "bigint";

function parse(transactionXdr: string): Result<Transaction, QuoteMismatchError> {
  return Result.try({
    try: () => {
      const parsed = TransactionBuilder.fromXDR(transactionXdr, STELLAR_TESTNET.networkPassphrase);
      return "innerTransaction" in parsed ? undefined : parsed;
    },
    catch: () => new QuoteMismatchError({ reason: "isn't Stellar testnet XDR" }),
  }).andThen((parsed) =>
    parsed === undefined ? mismatch("is a fee-bump transaction") : Result.ok(parsed),
  );
}

function callOf(transaction: Transaction): Result<Call, QuoteMismatchError> {
  const [operation, ...others] = transaction.operations;
  if (operation?.type !== "invokeHostFunction" || others.length > 0) {
    return mismatch("isn't one contract call");
  }
  if (operation.func.switch().name !== "hostFunctionTypeInvokeContract") {
    return mismatch("isn't a contract call");
  }
  const invoked = operation.func.invokeContract();
  if (
    Address.fromScAddress(invoked.contractAddress()).toString() !== STELLAR_TESTNET.rayController ||
    invoked.functionName().toString() !== "withdraw"
  ) {
    return mismatch("doesn't call RayController.withdraw");
  }
  const args = invoked.args();
  if (args.length !== WITHDRAW_ARGUMENTS) {
    return mismatch("doesn't have the arguments of RayController.withdraw");
  }
  const values: ReadonlyArray<unknown> = args.map(scValToNative);
  const [owner, index, recipient, stellarAmount, legs] = values;
  return typeof owner === "string" &&
    typeof index === "number" &&
    typeof recipient === "string" &&
    typeof stellarAmount === "bigint" &&
    Array.isArray(legs) &&
    legs.every(isLeg)
    ? Result.ok({ owner, index, recipient, stellarAmount, legs })
    : mismatch("has arguments that RayController.withdraw doesn't take");
}

export function checkQuote(quote: Readonly<QuoteView>): Result<QuoteView, QuoteMismatchError> {
  return parse(quote.transaction)
    .andThen((transaction) => callOf(transaction).map((call) => ({ transaction, call })))
    .andThen(({ transaction, call }) => {
      const sameLegs =
        call.legs.length === quote.legs.length &&
        quote.legs.every((shown, at) => {
          const signed = call.legs[at];
          return (
            signed !== undefined &&
            signed.domain === shown.domain &&
            signed.amount.toString() === shown.amount &&
            signed.max_fee.toString() === shown.maxFee
          );
        });
      if (transaction.source !== quote.owner || call.owner !== quote.owner) {
        return mismatch("is for another Owner");
      }
      if (call.index !== quote.index) {
        return mismatch("is for another Unified Wallet");
      }
      if (call.recipient !== quote.recipient) {
        return mismatch("sends to another recipient");
      }
      if (call.stellarAmount.toString() !== (quote.stellarLeg?.amount ?? "0")) {
        return mismatch("moves another amount on Stellar than the quote shows");
      }
      if (!sameLegs) {
        return mismatch("moves other amounts or fees than the quote shows");
      }
      if (Number(transaction.timeBounds?.maxTime ?? 0) * 1000 !== quote.expiresAt) {
        return mismatch("has another time limit than the quote shows");
      }
      return Result.ok(quote);
    });
}
