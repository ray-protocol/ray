import { fileURLToPath } from "node:url";
import { migrationsDir } from "@rayprotocol/db/migrations";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vite-plus";

const UNREACHABLE_RPC = "http://127.0.0.1:9";

export default defineConfig(async () => ({
  plugins: [
    cloudflareTest({
      config: fileURLToPath(import.meta.resolve("./cloudflare.config.ts")),
      remoteBindings: false,
      miniflare: {
        bindings: {
          FACILITATOR_PRIVATE_KEY:
            "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
          BASE_SEPOLIA_RPC_URL: UNREACHABLE_RPC,
          ARBITRUM_SEPOLIA_RPC_URL: UNREACHABLE_RPC,
          ARC_TESTNET_RPC_URL: UNREACHABLE_RPC,
          FACILITATOR_STELLAR_SECRET: "SDM44P5OKK57YSNBCL6RUBQOD2NN6LGQLJCEUU6YVGH653ELPW4A7R55",
          STELLAR_TESTNET_RPC_URL: "https://stellar-rpc.invalid",
          TEST_MIGRATIONS: await readD1Migrations(migrationsDir),
        },
      },
    }),
  ],
  test: {
    include: ["test/**/*.test.ts"],
    setupFiles: ["./test/apply-migrations.ts"],
  },
}));
