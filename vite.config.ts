import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import { defineConfig } from "vite-plus";

const VENDORED = [".agents/**", ".kiro/**", "contracts/**"];

const GENERATED = ["**/routeTree.gen.ts", "packages/db/migrations/**"];

const SHADCN_COMPONENTS = ["apps/app/src/components/ui/**", "apps/app/src/hooks/use-mobile.ts"];

const READONLY_ALLOW = [
  { from: "lib" as const, name: "Uint8Array" },
  {
    from: "package" as const,
    package: "@stellar/stellar-sdk",
    name: ["Keypair", "Transaction", "FeeBumpTransaction", "Operation"],
  },
  {
    from: "package" as const,
    package: "@stellar/stellar-base",
    name: ["Keypair", "Transaction", "FeeBumpTransaction", "Operation"],
  },
  { from: "package" as const, package: "hono", name: ["Context"] },
  { from: "package" as const, package: "react", name: ["ReactNode"] },
  { from: "package" as const, package: "viem", name: ["Chain"] },
  { from: "file" as const, name: ["DurableObjectState", "Env"] },
];

const THROWS_UNTIL_RESULT_SLICE = ["packages/core/lib/legs.ts", "packages/core/lib/wallets.ts"];

const DURABLE_OBJECTS = ["apps/facilitator/src/owner.ts"];

const THROWS_AT_PUBLIC_API = ["packages/x402/lib/accepts.ts"];

const WORKER_ENTRYPOINTS_READ_THE_CLOCK = ["apps/facilitator/src/index.ts"];

export default defineConfig({
  fmt: {
    ignorePatterns: [...VENDORED, ...GENERATED],
  },
  lint: {
    extends: [cloudflare],
    env: cloudflare.env,
    ignorePatterns: [...cloudflare.ignorePatterns, ...VENDORED, ...GENERATED, ...SHADCN_COMPONENTS],
    options: { typeCheck: true },
    jsPlugins: [
      { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
      "./tools/lint/functional.ts",
    ],
    rules: {
      "no-console": ["error", { allow: ["error"] }],
      "vite-plus/prefer-vite-plus-imports": "error",
      "no-param-reassign": ["error", { props: true }],
      "typescript/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "typescript/prefer-readonly-parameter-types": [
        "error",
        { ignoreInferredTypes: true, allow: READONLY_ALLOW },
      ],
      "functional/no-class": "error",
      "functional/no-throw": "error",
      "functional/no-try": "error",
    },
    overrides: [
      {
        files: ["apps/*/src/**", "packages/*/*.ts", "packages/*/lib/**"],
        rules: {
          "no-restricted-globals": ["error", "process"],
          "no-restricted-properties": [
            "error",
            { object: "Date", property: "now", message: "Take the clock as a deps argument." },
            { object: "Math", property: "random", message: "Take randomness as a deps argument." },
          ],
        },
      },
      {
        files: THROWS_UNTIL_RESULT_SLICE,
        rules: { "functional/no-class": "off", "functional/no-throw": "off" },
      },
      {
        files: WORKER_ENTRYPOINTS_READ_THE_CLOCK,
        rules: {
          "no-restricted-properties": [
            "error",
            { object: "Math", property: "random", message: "Take randomness as a deps argument." },
          ],
        },
      },
      {
        files: DURABLE_OBJECTS,
        rules: { "functional/no-class": "off" },
      },
      {
        files: ["apps/*/cloudflare.config.ts"],
        rules: { "import/no-namespace": "off" },
      },
      {
        files: THROWS_AT_PUBLIC_API,
        rules: { "functional/no-throw": "off" },
      },
      {
        files: ["tools/lint/**"],
        rules: { "typescript/prefer-readonly-parameter-types": "off" },
      },
      {
        files: ["scripts/**", "apps/*/bin/**", "examples/**"],
        rules: { "no-console": "off" },
      },
      {
        files: ["apps/*/bin/**"],
        rules: {
          "typescript/prefer-readonly-parameter-types": [
            "error",
            {
              ignoreInferredTypes: true,
              allow: [
                ...READONLY_ALLOW,
                { from: "package" as const, package: "better-result", name: ["Ok", "Err"] },
              ],
            },
          ],
        },
      },
    ],
  },
  run: {
    cache: true,
    tasks: {
      "lint:comments": { command: "vpx scripts/comments.ts", cache: false },
      "lint:boundaries": { command: "depcruise apps packages examples", cache: false },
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
    include: [
      "tools/lint/**/*.test.ts",
      "scripts/**/*.test.ts",
      "packages/*/tests/**/*.test.ts",
      "apps/relayer/test/**/*.test.ts",
    ],
  },
});
