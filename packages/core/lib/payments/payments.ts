import type { x402Facilitator } from "@x402/core/facilitator";
import type { SettleResponse, VerifyResponse } from "@x402/core/types";
import { Result, TaggedError } from "better-result";
import { admit } from "./admission.ts";
import type { PaymentRejectedError } from "./admission.ts";

export type Settlement = Pick<x402Facilitator, "getSupported" | "verify" | "settle">;

export type PaymentServiceDeps = { readonly settlement: Settlement };

export class SettlementFailedError extends TaggedError("SettlementFailedError")<{
  step: "verify" | "settle";
  message: string;
  cause: unknown;
}> {
  constructor(args: Readonly<{ step: "verify" | "settle"; cause: unknown }>) {
    super({ ...args, message: `The Facilitator failed to ${args.step} the payment. Try again.` });
  }
}

export type PaymentError = PaymentRejectedError | SettlementFailedError;

export type PaymentService = ReturnType<typeof createPaymentService>;

export function createPaymentService({ settlement }: PaymentServiceDeps) {
  return {
    supported: () => settlement.getSupported(),

    verify: (owner: string, body: unknown): Promise<Result<VerifyResponse, PaymentError>> =>
      admit(owner, body).andThenAsync(({ paymentPayload, paymentRequirements }) =>
        Result.tryPromise({
          try: () => settlement.verify(paymentPayload, paymentRequirements),
          catch: (cause) => new SettlementFailedError({ step: "verify", cause }),
        }),
      ),

    settle: (owner: string, body: unknown): Promise<Result<SettleResponse, PaymentError>> =>
      admit(owner, body).andThenAsync(({ paymentPayload, paymentRequirements }) =>
        Result.tryPromise({
          try: () => settlement.settle(paymentPayload, paymentRequirements),
          catch: (cause) => new SettlementFailedError({ step: "settle", cause }),
        }),
      ),
  };
}
