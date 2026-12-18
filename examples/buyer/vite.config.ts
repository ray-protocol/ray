import { defineConfig } from "vite-plus";

export default defineConfig({
  run: {
    tasks: {
      buy: { command: "vpx buy.ts", cache: false },
    },
  },
});
