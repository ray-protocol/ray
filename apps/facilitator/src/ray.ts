import type { EvmChainName } from "@rayprotocol/core/chains";
import { createOwnerService } from "@rayprotocol/core/owners";
import type { OwnerService } from "@rayprotocol/core/owners";
import { createPaymentService, settlementOf } from "@rayprotocol/core/payments";
import type {
  PaymentService,
  Settlement,
  SettlementScheme,
  StellarLedger,
} from "@rayprotocol/core/payments";
import { createEvmSchemes } from "@rayprotocol/evm/settlement";
import type { RpcUrls } from "@rayprotocol/evm/settlement";
import { createStellarSettlement } from "@rayprotocol/stellar/settlement";
import type { StellarSettlement } from "@rayprotocol/stellar/settlement";
import { StellarRpcError } from "@rayprotocol/core/withdrawals";
import { Result, panic } from "better-result";
import { drizzle } from "drizzle-orm/d1";

export type Ray = { readonly owners: OwnerService; readonly payments: PaymentService };

export type Settlements = { readonly settlement: Settlement; readonly stellar: StellarLedger };

export type SettlementsFor = (env: Env) => Settlements;

export type SchemesFor = (env: Env) => ReadonlyArray<SettlementScheme>;

export function rpcUrlsOf(env: Env): RpcUrls {
  return {
    "base-sepolia": env.BASE_SEPOLIA_RPC_URL,
    "arbitrum-sepolia": env.ARBITRUM_SEPOLIA_RPC_URL,
    "arc-testnet": env.ARC_TESTNET_RPC_URL,
  } satisfies Record<EvmChainName, string>;
}

export const evmSchemes: SchemesFor = (env) =>
  createEvmSchemes({ privateKey: env.FACILITATOR_PRIVATE_KEY, rpcUrls: rpcUrlsOf(env) }).match({
    ok: (schemes) => schemes,
    err: (error) => panic(error.message),
  });

export function stellarSettlementOf(env: Env): StellarSettlement | undefined {
  if (!env.FACILITATOR_STELLAR_SECRET) {
    return undefined;
  }
  return createStellarSettlement({
    feeSourceSecret: env.FACILITATOR_STELLAR_SECRET,
    rpcUrl: env.STELLAR_TESTNET_RPC_URL,
  }).match({
    ok: (settlement) => settlement,
    err: (error) => panic(error.message),
  });
}

const NO_STELLAR_LEDGER: StellarLedger = {
  landed: (hash) =>
    Promise.resolve(
      Result.err(
        new StellarRpcError({
          operation: "getTransaction",
          message: `The Facilitator has no Stellar account, so it can't read ${hash}`,
          cause: undefined,
        }),
      ),
    ),
};

export function settlementsWith(
  evmSchemesFor: SchemesFor,
  stellarFor: (env: Env) => StellarSettlement | undefined = stellarSettlementOf,
): SettlementsFor {
  return (env) => {
    const stellar = stellarFor(env);
    return stellar === undefined
      ? { settlement: settlementOf(evmSchemesFor(env)), stellar: NO_STELLAR_LEDGER }
      : {
          settlement: settlementOf([...evmSchemesFor(env), stellar.scheme]),
          stellar: stellar.ledger,
        };
  };
}

export const raySettlements: SettlementsFor = settlementsWith(evmSchemes);

export function composeRay(settlementsFor: SettlementsFor): (env: Env) => Ray {
  const known = new WeakMap<Env, Settlements>();
  const settlementsOf = (env: Env): Settlements => {
    const cached = known.get(env);
    if (cached !== undefined) {
      return cached;
    }
    const settlements = settlementsFor(env);
    known.set(env, settlements);
    return settlements;
  };
  return (env) => {
    const db = drizzle(env.DB);
    return {
      owners: createOwnerService({
        db,
        now: () => Date.now(),
        randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
        newId: () => crypto.randomUUID(),
      }),
      payments: createPaymentService({ ...settlementsOf(env), db }),
    };
  };
}
