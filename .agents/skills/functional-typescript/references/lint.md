# Lint rules

Oxlint enforces most of the rules, so a broken rule fails `vp check` (or `oxlint`) instead of waiting for review. Rule 5 and the core/shell split of rule 3 stay with review, since no lint rule can judge nesting or decide which code is the core.

| Rule | Lint rule | What it catches |
| --- | --- | --- |
| 1 Immutable data | `typescript/prefer-readonly-parameter-types` | A parameter typed `Array<T>`, a non-readonly field, or `Record<K, V>`, so mutating an input fails type checking |
| 1 Immutable data | `no-param-reassign` with `props: true` | Assigning to a parameter or its properties |
| 2 Errors are values | `functional/no-throw`, `functional/no-try` | `throw` and `try`/`catch`; the message names `Result.err`, `panic` and `Result.try` |
| 3 Core is deterministic | `no-restricted-properties`, `no-restricted-globals` | `Date.now`, `Math.random` and `process` inside the core's folders |
| 4 Exhaustive unions | `typescript/switch-exhaustiveness-check` | A `switch` on a union that misses a case |
| 6 Narrow by evidence | `typescript/consistent-type-assertions` with `assertionStyle: "never"`, `typescript/no-non-null-assertion`, `typescript/no-unsafe-type-assertion` | `as` casts (except `as const`) and `!` |
| 7 Plain functions | `functional/no-class` | Any class except `class X extends TaggedError("X")<{...}> {}` |

`functional/*` is a local Oxlint JS plugin: [`../assets/functional.ts`](../assets/functional.ts), with its `RuleTester` tests in [`../assets/functional.test.ts`](../assets/functional.test.ts). It reads only the syntax tree, so it runs on any TypeScript version. `eslint-plugin-functional` is not used: its `ts-api-utils` dependency crashes on load against TypeScript 7.

## Install in a Vite+ project

1. Copy both asset files to `lint/` and add `lint/**/*.test.ts` to `test.include`. Add `lint/**/*.ts` to the `tsconfig.json` that `vp check` type-checks.
2. Merge this into the root `vite.config.ts`. Set `CORE` to the folders that hold the functional core.

```ts
const CORE = ["packages/*/src/**"];

export default defineConfig({
  lint: {
    options: { typeAware: true, typeCheck: true },
    jsPlugins: ["./lint/functional.ts"],
    rules: {
      "no-param-reassign": ["error", { props: true }],
      "typescript/consistent-type-assertions": ["error", { assertionStyle: "never" }],
      "typescript/no-non-null-assertion": "error",
      "typescript/no-unsafe-type-assertion": "error",
      "typescript/prefer-readonly-parameter-types": [
        "error",
        { ignoreInferredTypes: true, allow: [{ from: "lib", name: "Uint8Array" }] },
      ],
      "typescript/switch-exhaustiveness-check": "error",
      "functional/no-class": "error",
      "functional/no-throw": "error",
      "functional/no-try": "error",
    },
    overrides: [
      {
        files: CORE,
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
        files: ["lint/**"],
        rules: { "typescript/prefer-readonly-parameter-types": "off" },
      },
    ],
  },
});
```

`ignoreInferredTypes` keeps callbacks such as `.map((item) => …)` out of rule 1, and `Uint8Array` has no readonly form. The plugin's own files take the parser's mutable node types, so rule 1 is off there.

## Code that can't comply yet

Run `vp lint` (or `oxlint`) and add the result to the survey table. Fix what the sweep fixes. Turn rules off in an `overrides` entry, never with a disable comment, for two kinds of code:

- **Throwaway code** such as spikes and prototypes: every rule above, by folder.
- **Code waiting for a rule 2 slice:** `functional/no-throw` and `functional/no-class` for exactly the files that still throw, in a named list such as `THROWS_UNTIL_RESULT_SLICE`. When an `adopt-better-result` slice moves a file onto `Result`, it removes the file from the list, so the list only shrinks.
