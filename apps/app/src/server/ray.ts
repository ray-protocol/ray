import { createActivityService } from "@rayprotocol/core/activity";
import { createOwnerService } from "@rayprotocol/core/owners";
import { createSignInService } from "@rayprotocol/core/sign-in";
import { createUsdcReader } from "@rayprotocol/evm/usdc";
import { createStellarUsdcReader } from "@rayprotocol/stellar/usdc";
import { createServerOnlyFn } from "@tanstack/react-start";
import { env, exports } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { liveRelayer } from "./relayer.ts";

const randomBytes = (length: number) => crypto.getRandomValues(new Uint8Array(length));

const signInService = () =>
  createSignInService({
    signingKey: env.SEP10_SIGNING_KEY,
    sessionSecret: env.SESSION_SECRET,
    homeDomain: env.HOME_DOMAIN,
    webAuthDomain: env.WEB_AUTH_DOMAIN,
    now: () => Date.now(),
    randomBytes,
  });

export const webAuth = createServerOnlyFn(() => ({
  signIn: signInService(),
  homeDomain: env.HOME_DOMAIN,
}));

export const ray = createServerOnlyFn(() => {
  const db = drizzle(env.DB);
  return {
    owners: createOwnerService({
      db,
      now: () => Date.now(),
      randomBytes,
      newId: () => crypto.randomUUID(),
    }),
    signIn: signInService(),
    activity: createActivityService({
      db,
      readers: {
        "base-sepolia": createUsdcReader({
          chain: "base-sepolia",
          rpcUrl: env.BASE_SEPOLIA_RPC_URL,
          maxBlockRange: 50_000,
          maxRangesPerRead: 10,
        }),
        "arbitrum-sepolia": createUsdcReader({
          chain: "arbitrum-sepolia",
          rpcUrl: env.ARBITRUM_SEPOLIA_RPC_URL,
          maxBlockRange: 2_000_000,
          maxRangesPerRead: 10,
        }),
        "arc-testnet": createUsdcReader({
          chain: "arc-testnet",
          rpcUrl: env.ARC_TESTNET_RPC_URL,
          maxBlockRange: 10_000,
          maxRangesPerRead: 3,
        }),
      },
      stellar: createStellarUsdcReader({ rpcUrl: env.STELLAR_TESTNET_RPC_URL }),
    }),
    withdrawing: {
      relayer: liveRelayer(env),
      schedule: (id: string) => exports.WithdrawalRelay.getByName(id).start(id),
    },
  };
});
