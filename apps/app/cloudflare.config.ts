import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/server.ts" with { type: "cf-worker" };

const PRODUCTION_HOST = "ray-app.luckzivanius.workers.dev";

export default defineConfig(({ mode }) => ({
  worker: {
    name: "ray-app",
    compatibilityDate: "2026-12-16",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint,
    exports: {
      WithdrawalRelay: exports.durableObject({ storage: "sqlite" }),
    },
    observability: {
      enabled: true,
      logs: { enabled: true },
      traces: { enabled: true, headSamplingRate: 0.05 },
    },
    env: {
      DB: bindings.d1({ name: "ray" }),
      SEP10_SIGNING_KEY: bindings.secret(),
      SESSION_SECRET: bindings.secret(),
      RELAYER_STELLAR_SECRET: bindings.secret(),
      RELAYER_EVM_PRIVATE_KEY: bindings.secret(),
      HOME_DOMAIN: bindings.text(mode === "production" ? PRODUCTION_HOST : "localhost"),
      WEB_AUTH_DOMAIN: bindings.text(mode === "production" ? PRODUCTION_HOST : "localhost:5173"),
      BASE_SEPOLIA_RPC_URL: bindings.text("https://base-sepolia-rpc.publicnode.com"),
      ARBITRUM_SEPOLIA_RPC_URL: bindings.text("https://sepolia-rollup.arbitrum.io/rpc"),
      ARC_TESTNET_RPC_URL: bindings.text("https://rpc.testnet.arc.io"),
      STELLAR_TESTNET_RPC_URL: bindings.text("https://soroban-testnet.stellar.org"),
    },
  },
}));
