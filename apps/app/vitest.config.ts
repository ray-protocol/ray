import { fileURLToPath } from "node:url";
import { migrationsDir } from "@rayprotocol/db/migrations";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import svgr from "vite-plugin-svgr";
import { defineConfig } from "vite-plus";

const UNREACHABLE = "http://127.0.0.1:9";
const UNREACHABLE_HTTPS = "https://127.0.0.1:9";

export default defineConfig(async () => ({
  plugins: [
    svgr({ include: "**/*.svg?react" }),
    cloudflareTest({
      config: fileURLToPath(import.meta.resolve("./cloudflare.config.ts")),
      main: fileURLToPath(import.meta.resolve("./test/worker.ts")),
      remoteBindings: false,
      miniflare: {
        bindings: {
          SEP10_SIGNING_KEY: "SABN2KTBBGHM7WTSAJE766YVO43V3IYDK64OWYH4NB2LESX67HWCVISW",
          SESSION_SECRET: "a-session-secret-of-at-least-32-bytes-for-tests",
          RELAYER_STELLAR_SECRET: "SDUG3APHDCO6KBHVXVR6GX3BG5MQPFZLO7N7ZX3DBRWTFVWDPRSMGUL5",
          RELAYER_EVM_PRIVATE_KEY:
            "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
          STELLAR_TESTNET_RPC_URL: UNREACHABLE_HTTPS,
          BASE_SEPOLIA_RPC_URL: UNREACHABLE,
          ARBITRUM_SEPOLIA_RPC_URL: UNREACHABLE,
          ARC_TESTNET_RPC_URL: UNREACHABLE,
          TEST_MIGRATIONS: await readD1Migrations(migrationsDir),
        },
      },
    }),
  ],
  resolve: {
    alias: [{ find: "@", replacement: fileURLToPath(new URL("./src", import.meta.url)) }],
  },
  test: {
    include: ["test/**/*.test.{ts,tsx}"],
    setupFiles: ["./test/apply-migrations.ts"],
  },
}));
