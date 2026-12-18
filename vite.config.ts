import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import { defineConfig } from "vite-plus";

const VENDORED = [".agents/**", ".kiro/**", "contracts/**"];

export default defineConfig({
  fmt: {
    ignorePatterns: VENDORED,
  },
  lint: {
    extends: [cloudflare],
    env: cloudflare.env,
    ignorePatterns: [...cloudflare.ignorePatterns, ...VENDORED],
    options: { typeCheck: true },
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: {
      "no-console": ["error", { allow: ["error"] }],
      "typescript/no-non-null-assertion": "off",
      "vite-plus/prefer-vite-plus-imports": "error",
    },
    overrides: [
      {
        files: ["scripts/**", "spikes/**"],
        rules: { "no-console": "off" },
      },
      {
        files: ["spikes/**"],
        rules: {
          "quality/no-unsafe-dictionary-type": "off",
          "typescript/no-explicit-any": "off",
          "typescript/no-unsafe-argument": "off",
          "typescript/no-unsafe-assignment": "off",
          "typescript/no-unsafe-call": "off",
          "typescript/no-unsafe-member-access": "off",
          "typescript/no-unsafe-return": "off",
          "typescript/no-unsafe-type-assertion": "off",
        },
      },
    ],
  },
  run: {
    cache: true,
    tasks: {
      "lint:comments": { command: "vpx scripts/comments.ts", cache: false },
      "test-vectors": { command: "vpx scripts/test-vectors.ts", cache: false },
      "factory-address": {
        command: [
          "forge script --root contracts/evm contracts/evm/script/WriteRayFactoryAddress.s.sol",
          "vpx scripts/test-vectors.ts",
        ],
        cache: false,
      },
    },
  },
  test: {
    include: ["scripts/**/*.test.ts", "packages/*/test/**/*.test.ts", "spikes/*/lib/**/*.test.ts"],
  },
});
