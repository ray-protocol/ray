import { cloudflare } from "@cloudflare/vite-plugin";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [cloudflare()],
  run: {
    tasks: {
      dev: { command: "cf dev --port 8787", cache: false },
      deploy: { command: "cf deploy", cache: false },
      seed: { command: "vpx bin/seed.ts", cache: false },
    },
  },
});
