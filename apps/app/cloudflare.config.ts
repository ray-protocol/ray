import { panic } from "better-result";
import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/server.ts" with { type: "cf-worker" };

type Environment = {
  readonly name: string;
  readonly database: string;
  readonly domains: ReadonlyArray<string>;
  readonly homeDomain: string;
  readonly webAuthDomain: string;
};

const LOCAL: Environment = {
  name: "ray-local-app",
  database: "ray-local",
  domains: [],
  homeDomain: "localhost",
  webAuthDomain: "localhost:5173",
};

const TESTNET: Environment = {
  name: "ray-testnet-app",
  database: "ray-testnet",
  domains: ["testnet-app.useray.xyz"],
  homeDomain: "testnet-app.useray.xyz",
  webAuthDomain: "testnet-app.useray.xyz",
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
    : panic(`apps/app has no mode "${named}". Use development or testnet.`);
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
      exports: {
        WithdrawalRelay: exports.durableObject({ storage: "sqlite" }),
      },
      observability: {
        enabled: true,
        logs: { enabled: true },
        traces: { enabled: true, headSamplingRate: 0.05 },
      },
      env: {
        DB: bindings.d1({ name: environment.database }),
        SEP10_SIGNING_KEY: bindings.secret(),
        SESSION_SECRET: bindings.secret(),
        RELAYER_STELLAR_SECRET: bindings.secret(),
        RELAYER_EVM_PRIVATE_KEY: bindings.secret(),
        HOME_DOMAIN: bindings.text(environment.homeDomain),
        WEB_AUTH_DOMAIN: bindings.text(environment.webAuthDomain),
        BASE_SEPOLIA_RPC_URL: bindings.text("https://base-sepolia-rpc.publicnode.com"),
        ARBITRUM_SEPOLIA_RPC_URL: bindings.text("https://sepolia-rollup.arbitrum.io/rpc"),
        ARC_TESTNET_RPC_URL: bindings.text("https://rpc.testnet.arc.io"),
        STELLAR_TESTNET_RPC_URL: bindings.text("https://soroban-testnet.stellar.org"),
      },
    },
  };
});
