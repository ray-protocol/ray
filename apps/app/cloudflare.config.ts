import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/server.ts" with { type: "cf-worker" };

const LOCAL = {
  name: "ray-app",
  database: "ray",
  domains: [],
  homeDomain: "localhost",
  webAuthDomain: "localhost:5173",
};

const TESTNET = {
  name: "ray-testnet-app",
  database: "ray-testnet",
  domains: ["testnet-app.useray.xyz"],
  homeDomain: "testnet-app.useray.xyz",
  webAuthDomain: "testnet-app.useray.xyz",
};

export default defineConfig(({ mode }) => {
  const environment = mode === "testnet" ? TESTNET : LOCAL;
  return {
    worker: {
      name: environment.name,
      compatibilityDate: "2026-12-16",
      compatibilityFlags: ["nodejs_compat"],
      entrypoint,
      domains: environment.domains,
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
