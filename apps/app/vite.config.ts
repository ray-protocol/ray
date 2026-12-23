import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import svgr from "vite-plugin-svgr";
import { LOCAL_DATABASE_ID, localStateDir } from "@rayprotocol/db/migrations";
import type { Plugin } from "vite-plus";
import { defineConfig, loadEnv } from "vite-plus";

const APP_DIR = fileURLToPath(new URL(".", import.meta.url));

const notSet = (missing: ReadonlyArray<string>, mode: string): string =>
  missing.length === 1
    ? `${missing.join("")} is not set in mode "${mode}". Put it in apps/app/.env.${mode}.`
    : `${missing.join(", ")} are not set in mode "${mode}". Put them in apps/app/.env.${mode}.`;

function requireEnv(mode: string, names: ReadonlyArray<string>): Plugin {
  const env = loadEnv(mode, APP_DIR, "VITE_");
  const missing = names.filter((name) => !env[name]);
  return {
    name: "ray:require-env",
    buildStart() {
      if (missing.length > 0) {
        this.error(notSet(missing, mode));
      }
    },
  };
}

export default defineConfig(({ command, mode }) => ({
  plugins: [
    requireEnv(mode, ["VITE_FACILITATOR_URL"]),
    cloudflare({
      viteEnvironment: { name: "ssr" },
      persistState: { path: localStateDir },
      config: (loaded) =>
        command === "serve"
          ? {
              ...loaded,
              worker: {
                ...loaded.worker,
                env: { ...loaded.worker.env, DB: { type: "d1", id: LOCAL_DATABASE_ID } },
              },
            }
          : loaded,
    }),
    tailwindcss(),
    tanstackStart(),
    react(),
    svgr({ include: "**/*.svg?react" }),
  ],
  resolve: {
    alias: [
      { find: "@", replacement: fileURLToPath(new URL("./src", import.meta.url)) },
      {
        find: /^@creit\.tech\/stellar-wallets-kit$/,
        replacement: "@creit-tech/stellar-wallets-kit",
      },
    ],
  },
  server: { port: 5173, strictPort: true },
  run: {
    tasks: {
      dev: { command: "cf dev", cache: false },
    },
  },
}));
