import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

export default defineConfig({
  plugins: [
    cloudflare({ viteEnvironment: { name: "ssr" } }),
    tailwindcss(),
    tanstackStart(),
    react(),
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
});
