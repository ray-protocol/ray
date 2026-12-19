import { fileURLToPath } from "node:url";
import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

const UNREACHABLE_RPC = "http://127.0.0.1:9";

export default defineConfig({
  plugins: [
    cloudflareTest({
      config: fileURLToPath(import.meta.resolve("./cloudflare.config.ts")),
      remoteBindings: false,
      miniflare: {
        bindings: {
          FACILITATOR_PRIVATE_KEY:
            "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
          SEP10_SIGNING_KEY: "SABN2KTBBGHM7WTSAJE766YVO43V3IYDK64OWYH4NB2LESX67HWCVISW",
          SESSION_SECRET: "test-session-secret-of-at-least-32-bytes",
          WEB_AUTH_DOMAIN: "facilitator.test",
          BASE_SEPOLIA_RPC_URL: UNREACHABLE_RPC,
          ARBITRUM_SEPOLIA_RPC_URL: UNREACHABLE_RPC,
          ARC_TESTNET_RPC_URL: UNREACHABLE_RPC,
        },
      },
    }),
  ],
  test: {
    include: ["test/**/*.test.ts"],
  },
});
