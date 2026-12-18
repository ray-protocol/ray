import { defineConfig } from "vite-plus";

const script = (file: string) => ({
  command: `vpx --env-file-if-exists=.env ${file}`,
  cache: false,
});

export default defineConfig({
  run: {
    tasks: {
      status: script("status.ts"),
      check1: script("check1.ts"),
      check3: script("check3.ts"),
      simulate1: script("simulate1.ts"),
    },
  },
});
