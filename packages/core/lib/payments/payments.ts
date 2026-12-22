import { payments } from "@rayprotocol/db/schema";
import { x402Facilitator } from "@x402/core/facilitator";
import type {
  Network,
  SchemeNetworkFacilitator,
  SettleResponse,
  VerifyResponse,
} from "@x402/core/types";
import { Result, TaggedError } from "better-result";
import { query } from "../database.ts";
import type { Database, DatabaseError } from "../database.ts";
import type { StellarRpcError } from "../withdrawals/ports.ts";
import { admit } from "./admission.ts";
import type { Payment, PaymentRejectedError } from "./admission.ts";

export type Settlement = Pick<x402Facilitator, "getSupported" | "verify" | "settle">;

export type SettlementScheme = {
  readonly network: Network;
  readonly scheme: SchemeNetworkFacilitator;
};

export type LandedTransaction = { readonly ledger: number; readonly paidAt: number };

export type StellarLedger = {
  readonly landed: (hash: string) => Promise<Result<LandedTransaction, StellarRpcError>>;
};

export type PaymentServiceDeps = {
  readonly settlement: Settlement;
  readonly stellar: StellarLedger;
  readonly db: Database;
};

export class SettlementFailedError extends TaggedError("SettlementFailedError")<{
  step: "verify" | "settle";
  message: string;
  cause: unknown;
}> {
  constructor(args: Readonly<{ step: "verify" | "settle"; cause: unknown }>) {
    super({ ...args, message: `The Facilitator failed to ${args.step} the payment. Try again.` });
  }
}

export type UnrecordedPayment = {
  readonly chain: string;
  readonly transactionHash: string;
  readonly receivingAddress: string;
  readonly sender: string | undefined;
  readonly amount: string;
};

export class PaymentNotRecordedError extends TaggedError("PaymentNotRecordedError")<{
  response: SettleResponse;
  payment: UnrecordedPayment;
  message: string;
  cause: StellarRpcError | DatabaseError | undefined;
}> {
  constructor(
    args: Readonly<{
      response: SettleResponse;
      payment: UnrecordedPayment;
      cause: StellarRpcError | DatabaseError | undefined;
    }>,
  ) {
    super({
      ...args,
      message: `Stellar payment ${args.response.transaction} settled, but Ray couldn't add it to the payments. Add it by hand from the transaction.`,
    });
  }
}

export type PaymentError = PaymentRejectedError | SettlementFailedError | PaymentNotRecordedError;

export type PaymentService = ReturnType<typeof createPaymentService>;

const ONE_TRANSFER_PER_PAYMENT = 0;
const LEDGER_READS = 3;

async function landedWithin(
  stellar: StellarLedger,
  hash: string,
  reads: number,
): Promise<Result<LandedTransaction, StellarRpcError>> {
  const landed = await stellar.landed(hash);
  return landed.isOk() || reads <= 1 ? landed : landedWithin(stellar, hash, reads - 1);
}

export function settlementOf(schemes: ReadonlyArray<SettlementScheme>): Settlement {
  return schemes.reduce(
    (facilitator, { network, scheme }) => facilitator.register(network, scheme),
    new x402Facilitator(),
  );
}

function record(
  { db, stellar }: Omit<PaymentServiceDeps, "settlement">,
  { chain, paymentRequirements }: Payment,
  response: SettleResponse,
): Promise<Result<SettleResponse, PaymentNotRecordedError>> {
  const { payer, transaction } = response;
  if (!response.success || chain.kind !== "stellar") {
    return Promise.resolve(Result.ok(response));
  }
  const payment: UnrecordedPayment = {
    chain: chain.slug,
    transactionHash: transaction,
    receivingAddress: paymentRequirements.payTo,
    sender: payer,
    amount: paymentRequirements.amount,
  };
  if (payer === undefined) {
    return Promise.resolve(
      Result.err(new PaymentNotRecordedError({ response, payment, cause: undefined })),
    );
  }
  return Result.gen(async function* () {
    const { ledger, paidAt } = yield* Result.await(
      landedWithin(stellar, transaction, LEDGER_READS),
    );
    yield* Result.await(
      query("save the payment", () =>
        db
          .insert(payments)
          .values({
            chain: chain.slug,
            receivingAddress: paymentRequirements.payTo,
            transactionHash: transaction,
            logIndex: ONE_TRANSFER_PER_PAYMENT,
            sender: payer,
            amount: paymentRequirements.amount,
            blockNumber: ledger,
            paidAt,
          })
          .onConflictDoNothing(),
      ),
    );
    return Result.ok(response);
  }).then((recorded) =>
    recorded.mapError((cause) => new PaymentNotRecordedError({ response, payment, cause })),
  );
}

export function createPaymentService({ settlement, ...recorder }: PaymentServiceDeps) {
  return {
    supported: () => settlement.getSupported(),

    verify: (
      owner: string,
      body: unknown,
    ): Promise<Result<VerifyResponse, PaymentRejectedError | SettlementFailedError>> =>
      admit(owner, body).andThenAsync(({ paymentPayload, paymentRequirements }) =>
        Result.tryPromise({
          try: () => settlement.verify(paymentPayload, paymentRequirements),
          catch: (cause) => new SettlementFailedError({ step: "verify", cause }),
        }),
      ),

    settle: (owner: string, body: unknown): Promise<Result<SettleResponse, PaymentError>> =>
      admit(owner, body).andThenAsync(async (payment) => {
        const settled = await Result.tryPromise({
          try: () => settlement.settle(payment.paymentPayload, payment.paymentRequirements),
          catch: (cause) => new SettlementFailedError({ step: "settle", cause }),
        });
        return settled.andThenAsync((response) => record(recorder, payment, response));
      }),
  };
}
