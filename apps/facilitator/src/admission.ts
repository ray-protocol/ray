import { RAY_CHAINS } from "@rayprotocol/core/chains";
import { UNIFIED_WALLETS_PER_OWNER, receivingAddress, walletId } from "@rayprotocol/core/wallets";
import { isPaymentPayloadV2, isPaymentRequirementsV2 } from "@x402/core/schemas";
import type { PaymentPayload, PaymentRequirements } from "@x402/core/types";
import { Result, TaggedError } from "better-result";

export type Payment = {
  readonly paymentPayload: PaymentPayload;
  readonly paymentRequirements: PaymentRequirements;
};

export type RejectionReason =
  | "invalid_payload"
  | "invalid_x402_version"
  | "unsupported_scheme"
  | "invalid_network"
  | "invalid_payment_requirements"
  | "invalid_exact_evm_payload_recipient_mismatch";

export class PaymentRejectedError extends TaggedError("PaymentRejectedError")<{
  reason: RejectionReason;
  network: string | undefined;
  message: string;
}> {}

const X402_VERSION = 2;
const SCHEME = "exact";
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export function admit(owner: string, body: unknown): Result<Payment, PaymentRejectedError> {
  if (!isPaymentBody(body)) {
    return reject(
      "invalid_payload",
      undefined,
      "The body must be { x402Version, paymentPayload, paymentRequirements } in x402 v2",
    );
  }
  const { paymentPayload, paymentRequirements } = body;
  const { network, scheme, asset, payTo } = paymentRequirements;
  if (body.x402Version !== X402_VERSION || paymentPayload.x402Version !== X402_VERSION) {
    return reject("invalid_x402_version", network, "Ray's Facilitator speaks x402 v2 only");
  }
  if (scheme !== SCHEME) {
    return reject("unsupported_scheme", network, `Ray's Facilitator settles the exact scheme only`);
  }
  const chain = RAY_CHAINS.testnet.find((candidate) => candidate.network === network);
  if (chain === undefined) {
    return reject(
      "invalid_network",
      network,
      `Ray's Facilitator settles on ${RAY_CHAINS.testnet.map((ray) => ray.name).join(", ")} only`,
    );
  }
  if (!isSameAddress(asset, chain.usdc)) {
    return reject(
      "invalid_payment_requirements",
      network,
      `Ray's Facilitator settles USDC only, which is ${chain.usdc} on ${chain.name}`,
    );
  }
  if (!receivingAddresses(owner).some((address) => isSameAddress(payTo, address))) {
    return reject(
      "invalid_exact_evm_payload_recipient_mismatch",
      network,
      `payTo ${payTo} isn't a Receiving address of this API key's Owner`,
    );
  }
  return Result.ok({ paymentPayload, paymentRequirements });
}

function receivingAddresses(owner: string): ReadonlyArray<string> {
  return Array.from({ length: UNIFIED_WALLETS_PER_OWNER }, (_, index) =>
    receivingAddress(walletId(owner, index)),
  );
}

function isSameAddress(a: string, b: string): boolean {
  return ADDRESS.test(a) && a.toLowerCase() === b.toLowerCase();
}

function isPaymentBody(body: unknown): body is Payment & { readonly x402Version: number } {
  return (
    typeof body === "object" &&
    body !== null &&
    "x402Version" in body &&
    typeof body.x402Version === "number" &&
    "paymentPayload" in body &&
    isPaymentPayloadV2(body.paymentPayload) &&
    "paymentRequirements" in body &&
    isPaymentRequirementsV2(body.paymentRequirements)
  );
}

function reject(
  reason: RejectionReason,
  network: string | undefined,
  message: string,
): Result<never, PaymentRejectedError> {
  return Result.err(new PaymentRejectedError({ reason, network, message }));
}
