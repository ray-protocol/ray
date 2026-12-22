import { bindings, defineConfig } from "cf/config";

const PRODUCTION_HOST = "ray-website.luckzivanius.workers.dev";

export default defineConfig(({ mode }) => ({
  worker: {
    name: "ray-website",
    compatibilityDate: "2026-12-16",
    compatibilityFlags: ["nodejs_compat"],
    entrypoint: "@tanstack/react-start/server-entry",
    observability: {
      enabled: true,
      logs: { enabled: true },
      traces: { enabled: true, headSamplingRate: 0.05 },
    },
    env: {
      DB: bindings.d1({ name: "ray" }),
      SEP10_SIGNING_KEY: bindings.secret(),
      SESSION_SECRET: bindings.secret(),
      HOME_DOMAIN: bindings.text(mode === "production" ? PRODUCTION_HOST : "localhost"),
      WEB_AUTH_DOMAIN: bindings.text(mode === "production" ? PRODUCTION_HOST : "localhost:5173"),
      BASE_SEPOLIA_RPC_URL: bindings.text("https://base-sepolia-rpc.publicnode.com"),
      ARBITRUM_SEPOLIA_RPC_URL: bindings.text("https://sepolia-rollup.arbitrum.io/rpc"),
      ARC_TESTNET_RPC_URL: bindings.text("https://rpc.testnet.arc.io"),
      STELLAR_TESTNET_RPC_URL: bindings.text("https://soroban-testnet.stellar.org"),
    },
  },
}));
