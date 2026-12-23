import { defineConfig } from "vite-plus";

const DEPENDENCIES = [
  "@scure/base",
  "@stellar/stellar-base",
  "@x402/core",
  "better-result",
  "viem",
];

export default defineConfig({
  pack: {
    entry: ["index.ts"],
    format: "esm",
    platform: "node",
    dts: { tsconfig: "tsconfig.pack.json" },
    deps: {
      alwaysBundle: [/^@rayprotocol\//],
      onlyBundle: [],
      onlyImport: DEPENDENCIES,
    },
  },
});
