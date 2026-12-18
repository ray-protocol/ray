import cloudflare from "@cloudflare/oxlint-config/vite-plus";
import { defineConfig } from "vite-plus";

const WORKERS = ["packages/facilitator/**"];

const VENDORED = [".agents/**", ".kiro/**", "contracts/**"];

const READONLY_ALLOW = [
  { from: "lib" as const, name: "Uint8Array" },
  {
    from: "package" as const,
    package: "@stellar/stellar-sdk",
    name: ["Keypair", "Transaction", "FeeBumpTransaction", "Operation"],
  },
  { from: "package" as const, package: "hono", name: ["Context"] },
  { from: "package" as const, package: "viem", name: ["Chain"] },
  { from: "file" as const, name: ["DurableObjectState", "Env"] },
];

const THROWS_UNTIL_RESULT_SLICE = ["packages/x402/src/leg.ts", "packages/x402/src/wallet.ts"];

const DURABLE_OBJECTS = ["packages/facilitator/src/owner.ts"];

const THROWS_AT_PUBLIC_API = ["packages/x402/src/accepts.ts"];

export default defineConfig({
  fmt: {
    ignorePatterns: VENDORED,
  },
  lint: {
    extends: [cloudflare],
    env: cloudflare.env,
    ignorePatterns: [...cloudflare.ignorePatterns, ...VENDORED],
    options: { typeCheck: true },
    jsPlugins: [
      { name: "vite-plus", specifier: "vite-plus/oxlint-plugin" },
      "./lint/functional.ts",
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
        files: ["packages/*/src/**"],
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
        files: DURABLE_OBJECTS,
        rules: { "functional/no-class": "off" },
      },
      {
        files: ["packages/*/cloudflare.config.ts"],
        rules: { "import/no-namespace": "off" },
      },
      {
        files: THROWS_AT_PUBLIC_API,
        rules: { "functional/no-throw": "off" },
      },
      {
        files: ["lint/**"],
        rules: { "typescript/prefer-readonly-parameter-types": "off" },
      },
      {
        files: ["scripts/**", "spikes/**", "packages/*/bin/**", "examples/**"],
        rules: { "no-console": "off" },
      },
      {
        files: ["packages/*/bin/**"],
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
          "typescript/consistent-type-assertions": "off",
          "typescript/no-non-null-assertion": "off",
          "typescript/prefer-readonly-parameter-types": "off",
          "functional/no-throw": "off",
          "functional/no-try": "off",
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
    include: [
      "lint/**/*.test.ts",
      "scripts/**/*.test.ts",
      "packages/*/test/**/*.test.ts",
      "spikes/*/lib/**/*.test.ts",
    ],
    exclude: [...WORKERS],
  },
});
