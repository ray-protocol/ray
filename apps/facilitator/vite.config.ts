import { cloudflare } from "@cloudflare/vite-plugin";
import { LOCAL_DATABASE_ID, localStateDir } from "@rayprotocol/db/migrations";
import { defineConfig } from "vite-plus";

export default defineConfig(({ command }) => ({
  plugins: [
    cloudflare({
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
  ],
  run: {
    tasks: {
      dev: { command: "cf dev --port 8787", cache: false },
      deploy: { command: "cf deploy", cache: false },
    },
  },
}));
