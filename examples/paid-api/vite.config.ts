import { defineConfig } from "vite-plus";

export default defineConfig({
  run: {
    tasks: {
      start: { command: "vpx server.ts", cache: false },
    },
  },
});
