import { panic } from "better-result";
import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

type Environment = {
  readonly name: string;
  readonly database: string;
  readonly domains: ReadonlyArray<string>;
};

const LOCAL: Environment = { name: "ray-local-facilitator", database: "ray-local", domains: [] };

const TESTNET: Environment = {
  name: "ray-testnet-facilitator",
  database: "ray-testnet",
  domains: ["testnet-facilitator.useray.xyz"],
};

const ENVIRONMENTS = {
  development: LOCAL,
  test: LOCAL,
  testnet: TESTNET,
} satisfies Readonly<Record<string, Environment>>;

const isMode = (mode: string): mode is keyof typeof ENVIRONMENTS =>
  Object.hasOwn(ENVIRONMENTS, mode);

function environmentOf(mode: string | undefined): Environment {
  const named = mode ?? "development";
  return isMode(named)
    ? ENVIRONMENTS[named]
    : panic(`apps/facilitator has no mode "${named}". Use development or testnet.`);
}

export default defineConfig(({ mode }) => {
  const environment = environmentOf(mode);
  return {
    worker: {
      name: environment.name,
      compatibilityDate: "2026-12-16",
      compatibilityFlags: ["nodejs_compat"],
      entrypoint,
      domains: [...environment.domains],
      observability: {
        enabled: true,
        logs: { enabled: true },
        traces: { enabled: true, headSamplingRate: 0.05 },
      },
      env: {
        DB: bindings.d1({ name: environment.database }),
        FACILITATOR_PRIVATE_KEY: bindings.secret(),
        FACILITATOR_STELLAR_SECRET: bindings.secret(),
        BASE_SEPOLIA_RPC_URL: bindings.text("https://base-sepolia-rpc.publicnode.com"),
        ARBITRUM_SEPOLIA_RPC_URL: bindings.text("https://sepolia-rollup.arbitrum.io/rpc"),
        ARC_TESTNET_RPC_URL: bindings.text("https://rpc.testnet.arc.io"),
        STELLAR_TESTNET_RPC_URL: bindings.text("https://soroban-testnet.stellar.org"),
      },
    },
  };
});
