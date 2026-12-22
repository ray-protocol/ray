import { Result, TaggedError } from "better-result";
import type { FacilitatorClient } from "@x402/core/server";
import type { DeepReadonly, Money, Network, SupportedResponse } from "@x402/core/types";
import { RAY_CHAINS, isRayEnv } from "@rayprotocol/core/chains";
import type { RayChain, RayEnv } from "@rayprotocol/core/chains";
import { receivingAddressOn } from "@rayprotocol/core/wallets";
import type { ReceivingAddress } from "@rayprotocol/core/wallets";

export type AcceptsOptions = {
  readonly walletId: string;
  readonly price: Money;
  readonly env: RayEnv;
  readonly facilitator: Facilitator | ReadonlyArray<Facilitator>;
};

type Facilitator = Readonly<FacilitatorClient>;

export type RayPaymentOption = {
  readonly scheme: "exact";
  readonly network: Network;
  readonly price: Money;
  readonly payTo: ReceivingAddress;
};

export class UnknownEnvError extends TaggedError("UnknownEnvError")<{
  env: unknown;
  message: string;
}> {}

export class FacilitatorSupportedError extends TaggedError("FacilitatorSupportedError")<{
  message: string;
  cause: unknown;
}> {}

export class NoRayChainError extends TaggedError("NoRayChainError")<{
  env: RayEnv;
  message: string;
}> {}

export type AcceptsError = UnknownEnvError | FacilitatorSupportedError | NoRayChainError;

const X402_VERSION = 2;
const SCHEME = "exact";

const supportedByFacilitator = new WeakMap<
  Facilitator,
  Promise<Result<SupportedResponse, FacilitatorSupportedError>>
>();

export async function accepts(options: Readonly<AcceptsOptions>): Promise<Array<RayPaymentOption>> {
  const result = await tryAccepts(options);
  if (result.isErr()) {
    throw result.error;
  }
  return result.value;
}

async function tryAccepts({
  walletId,
  price,
  env,
  facilitator,
}: Readonly<AcceptsOptions>): Promise<Result<Array<RayPaymentOption>, AcceptsError>> {
  if (!isRayEnv(env)) {
    return Result.err(
      new UnknownEnvError({
        env,
        message: `accepts() env must be ${Object.keys(RAY_CHAINS)
          .map((name) => `"${name}"`)
          .join(" or ")}, got ${JSON.stringify(env) ?? "nothing"}`,
      }),
    );
  }
  const payTo: Readonly<Record<RayChain["kind"], ReceivingAddress>> = {
    evm: receivingAddressOn("evm", walletId),
    stellar: receivingAddressOn("stellar", walletId),
  };
  const facilitators = Array.isArray(facilitator) ? facilitator : [facilitator];
  const supported = Result.all(await Promise.all(facilitators.map(supportedOnce)));
  return supported.andThen((answers) => {
    const chains: ReadonlyArray<RayChain> = RAY_CHAINS[env];
    const offered = chains.flatMap(({ kind, network }): ReadonlyArray<RayPaymentOption> =>
      answers.some((answer) => supportsExact(answer, network))
        ? [{ scheme: SCHEME, network, price, payTo: payTo[kind] }]
        : [],
    );
    if (offered.length === 0) {
      return Result.err(
        new NoRayChainError({
          env,
          message: `None of the facilitators supports the exact scheme on a Ray ${env} chain (${chains
            .map(({ name }) => name)
            .join(", ")}), so there is no way to pay`,
        }),
      );
    }
    return Result.ok(offered);
  });
}

function supportedOnce(
  facilitator: Facilitator,
): Promise<Result<SupportedResponse, FacilitatorSupportedError>> {
  const cached = supportedByFacilitator.get(facilitator);
  if (cached !== undefined) {
    return cached;
  }
  const answer = Result.tryPromise({
    try: () => facilitator.getSupported(),
    catch: (cause) =>
      new FacilitatorSupportedError({
        message: `A facilitator didn't say which chains it supports: ${cause instanceof Error ? cause.message : String(cause)}`,
        cause,
      }),
  }).then((result) => {
    if (result.isErr()) {
      supportedByFacilitator.delete(facilitator);
    }
    return result;
  });
  supportedByFacilitator.set(facilitator, answer);
  return answer;
}

function supportsExact({ kinds }: DeepReadonly<SupportedResponse>, network: Network): boolean {
  return kinds.some(
    (kind) =>
      kind.x402Version === X402_VERSION && kind.scheme === SCHEME && kind.network === network,
  );
}
