import { RAY_CHAINS } from "../chains.ts";
import type { RayChain } from "../chains.ts";
import {
  UNIFIED_WALLETS_PER_OWNER,
  receivingAddress,
  stellarReceivingAddress,
  walletId,
} from "../wallets.ts";
import { isPaymentPayloadV2, isPaymentRequirementsV2 } from "@x402/core/schemas";
import type { PaymentPayload, PaymentRequirements } from "@x402/core/types";
import { Result, TaggedError } from "better-result";

export type Payment = {
  readonly chain: RayChain;
  readonly paymentPayload: PaymentPayload;
  readonly paymentRequirements: PaymentRequirements;
};

export type RejectionReason =
  | "invalid_payload"
  | "invalid_x402_version"
  | "unsupported_scheme"
  | "invalid_network"
  | "invalid_payment_requirements"
  | "invalid_exact_evm_payload_recipient_mismatch"
  | "invalid_exact_stellar_payload_wrong_recipient";

export class PaymentRejectedError extends TaggedError("PaymentRejectedError")<{
  reason: RejectionReason;
  network: string | undefined;
  message: string;
}> {}

const X402_VERSION = 2;
const SCHEME = "exact";
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;
const RAY_TESTNETS: ReadonlyArray<RayChain> = RAY_CHAINS.testnet;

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
  const chain = RAY_TESTNETS.find((candidate) => candidate.network === network);
  if (chain === undefined) {
    return reject(
      "invalid_network",
      network,
      `Ray's Facilitator settles on ${RAY_TESTNETS.map((ray) => ray.name).join(", ")} only`,
    );
  }
  if (!isSameAddress(chain, asset, chain.usdc)) {
    return reject(
      "invalid_payment_requirements",
      network,
      `Ray's Facilitator settles USDC only, which is ${chain.usdc} on ${chain.name}`,
    );
  }
  if (!receivingAddresses(chain, owner).some((address) => isSameAddress(chain, payTo, address))) {
    return reject(
      chain.kind === "evm"
        ? "invalid_exact_evm_payload_recipient_mismatch"
        : "invalid_exact_stellar_payload_wrong_recipient",
      network,
      `payTo ${payTo} isn't a Receiving address of this API key's Owner on ${chain.name}`,
    );
  }
  return Result.ok({ chain, paymentPayload, paymentRequirements });
}

function receivingAddresses(chain: RayChain, owner: string): ReadonlyArray<string> {
  const addressOf = chain.kind === "evm" ? receivingAddress : stellarReceivingAddress;
  return Array.from({ length: UNIFIED_WALLETS_PER_OWNER }, (_, index) =>
    addressOf(walletId(owner, index)),
  );
}

function isSameAddress(chain: RayChain, a: string, b: string): boolean {
  return chain.kind === "evm" ? ADDRESS.test(a) && a.toLowerCase() === b.toLowerCase() : a === b;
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
