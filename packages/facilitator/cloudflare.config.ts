import { bindings, defineConfig, exports } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
  worker: {
    name: "ray-facilitator",
    compatibilityDate: "2026-12-16",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint,
    observability: {
      enabled: true,
      logs: { enabled: true },
      traces: { enabled: true, headSamplingRate: 0.05 },
    },
    exports: {
      Owner: exports.durableObject({ storage: "sqlite" }),
    },
    env: {
      FACILITATOR_PRIVATE_KEY: bindings.secret(),
      SEED_TOKEN: bindings.secret(),
      BASE_SEPOLIA_RPC_URL: bindings.text("https://sepolia.base.org"),
      ARBITRUM_SEPOLIA_RPC_URL: bindings.text("https://sepolia-rollup.arbitrum.io/rpc"),
      ARC_TESTNET_RPC_URL: bindings.text("https://rpc.testnet.arc.io"),
    },
  },
});
