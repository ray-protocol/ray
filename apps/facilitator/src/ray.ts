import type { EvmChainName } from "@rayprotocol/core/chains";
import { createOwnerService } from "@rayprotocol/core/owners";
import type { OwnerService } from "@rayprotocol/core/owners";
import { createPaymentService } from "@rayprotocol/core/payments";
import type { PaymentService, Settlement } from "@rayprotocol/core/payments";
import { createEvmSettlement } from "@rayprotocol/evm/settlement";
import type { RpcUrls } from "@rayprotocol/evm/settlement";
import { panic } from "better-result";
import { drizzle } from "drizzle-orm/d1";

export type Ray = { readonly owners: OwnerService; readonly payments: PaymentService };

export type SettlementFor = (env: Env) => Settlement;

export function rpcUrlsOf(env: Env): RpcUrls {
  return {
    "base-sepolia": env.BASE_SEPOLIA_RPC_URL,
    "arbitrum-sepolia": env.ARBITRUM_SEPOLIA_RPC_URL,
    "arc-testnet": env.ARC_TESTNET_RPC_URL,
  } satisfies Record<EvmChainName, string>;
}

export const evmSettlement: SettlementFor = (env) =>
  createEvmSettlement({ privateKey: env.FACILITATOR_PRIVATE_KEY, rpcUrls: rpcUrlsOf(env) }).match({
    ok: (settlement) => settlement,
    err: (error) => panic(error.message),
  });

export function composeRay(settlementFor: SettlementFor): (env: Env) => Ray {
  const settlements = new WeakMap<Env, Settlement>();
  const settlementOf = (env: Env): Settlement => {
    const known = settlements.get(env);
    if (known !== undefined) {
      return known;
    }
    const settlement = settlementFor(env);
    settlements.set(env, settlement);
    return settlement;
  };
  return (env) => ({
    owners: createOwnerService({
      db: drizzle(env.DB),
      now: () => Date.now(),
      randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
      newId: () => crypto.randomUUID(),
    }),
    payments: createPaymentService({ settlement: settlementOf(env) }),
  });
}
