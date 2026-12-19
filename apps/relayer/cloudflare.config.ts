import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "ray-relayer",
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
      RELAYER_STELLAR_SECRET: bindings.secret(),
      RELAYER_EVM_PRIVATE_KEY: bindings.secret(),
      STELLAR_RPC_URL: bindings.text("https://soroban-testnet.stellar.org"),
      BASE_SEPOLIA_RPC_URL: bindings.text("https://sepolia.base.org"),
      ARBITRUM_SEPOLIA_RPC_URL: bindings.text("https://sepolia-rollup.arbitrum.io/rpc"),
      ARC_TESTNET_RPC_URL: bindings.text("https://rpc.testnet.arc.io"),
    },
  },
});
