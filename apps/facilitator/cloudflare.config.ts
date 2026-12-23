import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

const LOCAL = { name: "ray-facilitator", database: "ray", domains: [] };

const TESTNET = {
  name: "ray-testnet-facilitator",
  database: "ray-testnet",
  domains: ["testnet-facilitator.useray.xyz"],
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
      observability: {
        enabled: true,
        logs: { enabled: true },
        traces: { enabled: true, headSamplingRate: 0.05 },
      },
      env: {
        DB: bindings.d1({ name: environment.database }),
        FACILITATOR_PRIVATE_KEY: bindings.secret(),
        FACILITATOR_STELLAR_SECRET: bindings.secret(),
        BASE_SEPOLIA_RPC_URL: bindings.text("https://sepolia.base.org"),
        ARBITRUM_SEPOLIA_RPC_URL: bindings.text("https://sepolia-rollup.arbitrum.io/rpc"),
        ARC_TESTNET_RPC_URL: bindings.text("https://rpc.testnet.arc.io"),
        STELLAR_TESTNET_RPC_URL: bindings.text("https://soroban-testnet.stellar.org"),
      },
    },
  };
});
