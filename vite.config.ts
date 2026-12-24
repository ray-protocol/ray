import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import { defineConfig } from "vite-plus";

const VENDORED = [
  ".agents/**",
  ".kiro/**",
  "contracts/**",
  "apps/website/public/kit/**",
  "apps/website/src/stageshow/**",
];

const GENERATED = ["**/routeTree.gen.ts", "packages/db/migrations/**"];

const SHADCN_COMPONENTS = [
  "apps/app/src/components/ui/**",
  "apps/app/src/hooks/use-mobile.ts",
  "apps/app/src/hooks/use-highlighted-code.ts",
  "apps/app/src/lib/highlighter.tsx",
  "apps/website/src/components/ui/**",
  "apps/website/src/hooks/use-highlighted-code.ts",
  "apps/website/src/lib/highlighter.tsx",
];

const READONLY_ALLOW = [
  { from: "lib" as const, name: ["Uint8Array", "Promise"] },
  {
    from: "package" as const,
    package: "@stellar/stellar-sdk",
    name: ["Keypair", "Transaction", "FeeBumpTransaction", "Operation", "ScVal", "ContractEvent"],
  },
  {
    from: "package" as const,
    package: "@stellar/stellar-base",
    name: ["Keypair", "Transaction", "FeeBumpTransaction", "Operation", "ScVal"],
  },
  { from: "package" as const, package: "hono", name: ["Context"] },
  { from: "package" as const, package: "react", name: ["ReactNode"] },
  { from: "package" as const, package: "viem", name: ["Chain"] },
  { from: "file" as const, name: ["DurableObjectState", "Env", "Act"] },
  { from: "package" as const, package: "better-result", name: ["Ok", "Err"] },
];

const THROWS_UNTIL_RESULT_SLICE = ["packages/core/lib/legs.ts", "packages/core/lib/wallets.ts"];

const TAKES_A_DATABASE = [
  "packages/core/lib/owners/owners.ts",
  "packages/core/lib/activity/activity.ts",
  "packages/core/lib/payments/payments.ts",
  "packages/core/lib/relayer/relayer.ts",
  "packages/core/lib/relayer/store.ts",
];

const TAKES_THE_RELAYER_SERVICE = ["apps/app/src/server/withdrawing.ts"];

const TAKES_THE_SIGN_IN_SERVICE = ["apps/app/src/server/web-auth.ts"];

const THROWS_AT_PUBLIC_API = ["packages/x402/lib/accepts.ts"];

const COMPOSITION_ROOTS_READ_THE_CLOCK = [
  "apps/facilitator/src/ray.ts",
  "apps/app/src/server/ray.ts",
  "apps/app/src/server/relayer.ts",
  "apps/app/src/server/withdrawal-relay.ts",
];

const DURABLE_OBJECTS_ARE_CLASSES = ["apps/app/src/server/withdrawal-relay.ts"];

const APPS_REACH_THE_WORLD_THROUGH_CORE = {
  paths: [
    { name: "@rayprotocol/db/schema", message: "Apps reach the tables through @rayprotocol/core." },
    { name: "@stellar/stellar-sdk", message: "Stellar RPC calls belong in @rayprotocol/stellar." },
    { name: "@x402/evm", message: "x402 settlement belongs in @rayprotocol/evm." },
    {
      name: "@x402/stellar",
      message: "x402 settlement on Stellar belongs in @rayprotocol/stellar.",
    },
  ],
};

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
        files: ["apps/*/src/**", "apps/*/bin/**"],
        rules: {
          "no-restricted-imports": ["error", APPS_REACH_THE_WORLD_THROUGH_CORE],
        },
      },
      {
        files: ["apps/*/src/**"],
        rules: {
          "no-restricted-globals": [
            "error",
            "process",
            {
              name: "fetch",
              message: "Apps call core, and core reaches other services through adapters.",
            },
          ],
          "no-restricted-properties": [
            "error",
            { object: "Date", property: "now", message: "Take the clock as a deps argument." },
            { object: "Math", property: "random", message: "Take randomness as a deps argument." },
          ],
        },
      },
      {
        files: ["packages/*/*.ts", "packages/*/lib/**"],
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
        files: COMPOSITION_ROOTS_READ_THE_CLOCK,
        rules: {
          "no-restricted-properties": [
            "error",
            { object: "Math", property: "random", message: "Take randomness as a deps argument." },
          ],
        },
      },
      {
        files: ["apps/*/cloudflare.config.ts"],
        rules: { "import/no-namespace": "off" },
      },
      {
        files: [...TAKES_A_DATABASE, ...TAKES_THE_RELAYER_SERVICE, ...TAKES_THE_SIGN_IN_SERVICE],
        rules: { "typescript/prefer-readonly-parameter-types": "off" },
      },
      {
        files: DURABLE_OBJECTS_ARE_CLASSES,
        rules: { "functional/no-class": "off" },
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
      "lint:boundaries": { command: "depcruise apps packages examples scripts", cache: false },
      "db:migrate:local": { command: "vpx scripts/migrate-local.ts", cache: false },
      "test-vectors": { command: "vpx scripts/test-vectors.ts", cache: false },
      "check:x402": { command: "vpx scripts/check-x402-pack.ts", cache: false },
      "publish:x402": {
        command: [
          "vpx scripts/check-x402-pack.ts",
          "vp -C packages/x402 pm publish -- --ignore-scripts",
        ],
        cache: false,
      },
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
    include: ["tools/lint/**/*.test.ts", "scripts/**/*.test.ts", "packages/*/tests/**/*.test.ts"],
  },
});
