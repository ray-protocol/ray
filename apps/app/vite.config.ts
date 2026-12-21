import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import svgr from "vite-plugin-svgr";
import { LOCAL_DATABASE_ID, localStateDir } from "@rayprotocol/db/migrations";
import { defineConfig } from "vite-plus";

export default defineConfig(({ command }) => ({
  plugins: [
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
      deploy: { command: "cf deploy", cache: false },
    },
  },
}));
