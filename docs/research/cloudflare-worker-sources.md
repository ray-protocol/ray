# Cloudflare Worker sources

Facts checked on Dec 18, 2026 for a Hono 5 Worker with a SQLite-backed Durable Object, built with `cf` 1.2.0 and `@cloudflare/vite-plugin` 2.x in this pnpm + Vite+ 1.10.0 monorepo. Sources are developers.cloudflare.com pages (fetched as Markdown), installed npm packages, and runs in a scratch project outside the repo (`/tmp/cfr/demo`, created with `cf init demo --package-manager pnpm --no-install`, and `/tmp/cfr/mono`, a two-package pnpm workspace). Nothing was signed in to, deployed or created on Cloudflare. "Observed" means a local run in that scratch project.

Versions resolved: `cf` 1.2.0 → `@cloudflare/config` 1.3.0, `@cloudflare/vite-plugin` 2.2.0 latest (2.1.1 resolved in the scratch project), `@cloudflare/vitest-plugin` 1.13.0 latest, `hono` 5.0.3, `viem` 2.58.14, `workerd` 1.20261210.1, Vitest 5.1.2 inside `vite-plus` 1.10.0.

## 1. `cloudflare.config.ts`

- `cf/config` re-exports `@cloudflare/config/public` (`node_modules/cf/dist/config.d.mts`). Its values are `bindings`, `defineConfig`, `defineContainer`, `defineWorker`, `exports` and `triggers` (`@cloudflare/config/dist/public.d.mts`).
- Signatures (`@cloudflare/config/dist/public-sxv8fecx.d.mts`):
  ```ts
  declare function defineConfig<const TInput extends ConfigInput<CloudflareConfig>>(config: TInput & CheckedConfig<TInput, CloudflareConfig>): TInput; // :1431
  // bindings
  text<T extends string>(value: T): TextBinding<T>;                                   // :2466
  json<T extends Json>(value: T): JsonBinding<T>;                                     // :2389
  secret(): SecretBinding;                                                            // :2444, interface SecretBinding { type: "secret" } :1988
  durableObject<TWorker extends WorkerReference, TExportName extends DurableObjectExportName<TWorker>>(
    options: DurableObjectBindingOptions<TWorker, TExportName>): DurableObjectBinding<TWorker, NoInfer<TExportName>>; // :2356, options { worker; exportName } :1685
  // exports
  durableObject<TContainer extends ContainerDefinition | undefined = undefined>(
    options: DurableObjectCreatedExportOptions<TContainer>): DurableObjectCreatedExport<TContainer>; // :422
  // DurableObjectCreatedExportOptions = { state?: "created" } & ({ storage: "sqlite"; container?: TContainer } | { storage: "legacy-kv" }) :266
  ```
- `worker` fields: `name` and `compatibilityDate` are required. `entrypoint` is required for a Worker that runs code. Optional fields include `compatibilityFlags?: string[]`, `env`, `exports`, `observability`, `limits` and `placement` ([cloudflare-config](https://developers.cloudflare.com/cf/projects/cloudflare-config/index.md#configure-the-worker); `public-sxv8fecx.d.mts:957`).
- The `worker.exports` map replaces Wrangler's ordered `migrations` list. `exports.durableObject({ storage: "sqlite" })` is the equivalent of `new_sqlite_classes`. Renames and deletes are tombstones in the same map (`state: "renamed"`, `"deleted"`, `"transferred"`, `"expecting-transfer"`). You keep each tombstone until the deploy response says it is safe to remove ([cloudflare-config, Manage Durable Object lifecycle](https://developers.cloudflare.com/cf/projects/cloudflare-config/index.md#manage-durable-object-lifecycle)). `cf migrate` does not convert Wrangler `migrations` ([reference](https://developers.cloudflare.com/cf/wrangler/reference/index.md#configuration-fields)).
- A live Durable Object export shows up on `ctx.exports.<Class>` with no `env` binding. `bindings.durableObject()` is for another Worker's class: its doc comment says "For this Worker's own exports, use `ctx.exports` instead" (`public-sxv8fecx.d.mts:1686-1691`). Observed: `bindings.durableObject({ worker: "demo", exportName: "Keys" })` with a string `worker` gives an untyped `DurableObjectStub<undefined>`, so `stub.owner()` fails to type-check. `c.executionCtx.exports.Keys.getByName(...)` type-checks and works.
- `ctx.exports` is on by default for `compatibilityDate` 2025-11-17 or later. Adding `enable_ctx_exports` at a later date is redundant and makes `workerd` warn ([context](https://developers.cloudflare.com/workers/runtime-apis/context/index.md#exports), [compat flags](https://developers.cloudflare.com/workers/configuration/compatibility-flags/index.md#enable-ctxexports)).
- Secrets: `bindings.secret()` is the equivalent of Wrangler's `secrets.required` ([reference](https://developers.cloudflare.com/cf/wrangler/reference/index.md#configuration-fields)). The value is set outside the config, and its type in `Env` is `string` ([cloudflare-config, Declare bindings](https://developers.cloudflare.com/cf/projects/cloudflare-config/index.md#declare-bindings)).
- Local values for `cf dev` with the Vite plugin come from `.env`, `.env.local`, `.env.<MODE>` and `.env.<MODE>.local` (later files win), plus `.dev.vars.<MODE>` if it exists, otherwise `.dev.vars`. Put them in the project directory ([projects, Local variables and secrets](https://developers.cloudflare.com/cf/projects/index.md#local-variables-and-secrets)). Observed: `API_SECRET=local-dev-secret` in `.dev.vars` reached `c.env.API_SECRET` under both `cf dev` and `vp test`. `cf init` adds `.dev.vars*` and `.env*` to `.gitignore` ([first-worker](https://developers.cloudflare.com/cf/get-started/first-worker/index.md#start-from-an-existing-project)).
- Vitest with `config: true` resolves declared secrets from `.dev.vars`, `.env` or shell variables. `miniflare.bindings` overrides matching names ([vitest configuration](https://developers.cloudflare.com/workers/testing/vitest-integration/configuration/index.md#use-explicit-test-bindings)).
- Observability type (`public-sxv8fecx.d.mts:1124-1206`): `{ enabled?, headSamplingRate?, redactQueryString?, issues?: { enabled? }, logs?: { enabled?, headSamplingRate?, invocationLogs?, persist?, destinations? }, traces?: { enabled?, headSamplingRate?, persist?, destinations? } }`. `cf init` writes logs on, traces on at `headSamplingRate: 0.05`, and Issues on. It prints that usage may incur charges (observed).
- `"type": "module"` is required in `package.json` for `cf` to load `cloudflare.config.ts` ([cloudflare-config](https://developers.cloudflare.com/cf/projects/cloudflare-config/index.md)).
- Config that built and ran locally (observed: `.cloudflare/output/v1/workers/default/worker.config.json` held `"exports":{"Keys":{"type":"durable-object","storage":"sqlite"}}` and `"API_SECRET":{"type":"secret"}`):
  ```ts
  import { bindings, defineConfig, exports } from "cf/config";
  import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

  export default defineConfig({
    worker: {
      name: "demo",
      compatibilityDate: "2026-12-16",
      compatibilityFlags: ["nodejs_compat"],
      entrypoint,
      observability: {
        enabled: true,
        logs: { enabled: true },
        traces: { enabled: true, headSamplingRate: 0.05 },
      },
      exports: { Keys: exports.durableObject({ storage: "sqlite" }) },
      env: {
        WORLD: bindings.text("World"),
        API_SECRET: bindings.secret(),
      },
    },
  });
  ```

## 2. `cf dev`, `cf build`, `cf deploy`, and Vite

- `cf` does not bundle or serve anything itself. In a Vite or Vite+ project it runs the project's `vite` or `vp`, including one hoisted to the workspace root. Otherwise it uses the Cloudflare Vite plugin or Wrangler from `package.json` ([projects](https://developers.cloudflare.com/cf/projects/index.md#how-cf-runs-your-project)). Observed: `cf dev` printed "Delegating to …/vite-plus/bin/vp dev", and `cf build` delegated to `vp build`.
- `cf build` and `cf deploy` run the framework's build command, not the `build` script. `cf build` writes `.cloudflare/output/v1/` and needs no credentials. `cf deploy --dry-run` builds and validates with no API requests ([projects](https://developers.cloudflare.com/cf/projects/index.md#build)). Observed: the dry run printed a total upload of 756 KiB (179 KiB gzip) with viem included.
- `cf dev` forwards extra arguments to the dev server, for example `cf dev --port 8788`. Local Explorer is at `/cdn-cgi/local/explorer` ([projects](https://developers.cloudflare.com/cf/projects/index.md#start-development)). Local DO and KV state goes to `.cloudflare/state/v3` ([projects](https://developers.cloudflare.com/cf/projects/index.md#local-resource-data)).
- A project counts as configured only when `cloudflare.config.ts` exists in the directory where the command runs. Without that file, `cf dev`, `cf build` and `cf deploy` run automatic setup, and in CI they apply it without asking ([projects](https://developers.cloudflare.com/cf/projects/index.md#automatic-configuration)).
- Files from `cf init` (observed in `/tmp/cfr/demo`):
  ```json
  "scripts": {
    "dev": "cf dev", "build": "cf build", "deploy": "cf deploy",
    "check": "cf workers types && vp check", "format": "vp fmt", "test": "vp test",
    "typecheck": "cf workers types && vp check --no-fmt --no-lint"
  },
  "devDependencies": {
    "@cloudflare/oxlint-config": "0.3.0", "@cloudflare/vite-plugin": "^2.0.0",
    "@cloudflare/vitest-plugin": "^1.8.3", "cf": "^1.2.0", "typescript": "^7.0.2",
    "vite": "npm:@voidzero-dev/vite-plus-core@8.4.2000", "vite-plus": "1.10.0", "vitest": "5.1.2"
  }
  ```
  ```ts
  // vite.config.ts (cf init also adds fmt and lint blocks)
  import { cloudflare } from "@cloudflare/vite-plugin";
  import { defineConfig } from "vite-plus";
  export default defineConfig({ plugins: [cloudflare()] });

  // vitest.config.ts
  import { cloudflareTest } from "@cloudflare/vitest-plugin";
  import { defineConfig } from "vite-plus";
  export default defineConfig({ plugins: [cloudflareTest({ config: true })] });
  ```
  `cf init` also writes `pnpm-workspace.yaml` with `overrides: { vite: "npm:@voidzero-dev/vite-plus-core@8.4.2000", vitest: "5.1.2" }` and `allowBuilds: { esbuild: true, workerd: true }`. This repo's root `pnpm-workspace.yaml` already pins the same `vite` alias.
- A package can have its own `vite.config.ts`. Vite+ says: "You can still have separate `vite.config.ts` files in each package for the Vite, Vitest, framework or runtime configuration." `vp lint`, `vp fmt` and `vp check` still use the root `lint` and `fmt` blocks, and package configs can't replace them ([`node_modules/vite-plus/docs/guide/monorepo.md`](../../node_modules/vite-plus/docs/guide/monorepo.md)). Run a package's commands with `vp -C packages/<name> dev` (same file).
- Observed in `/tmp/cfr/mono`: `packages/api/vite.config.ts` held only `plugins: [cloudflare()]`, with no `lint` or `fmt` blocks. `cf dev --port 8799` run in `packages/api` served the Hono routes, the SQLite DO and the `.dev.vars` secret. `cf deploy --dry-run` in the same directory also passed.
- Cloudflare's Vite+ page says to put `@cloudflare/oxlint-config` under `lint` in the root `vite.config.ts`, and to use `vp run build` (not `vp build`) to run a `build` script ([vite-plus](https://developers.cloudflare.com/workers/vite-plugin/vite-plus/index.md)). This repo already extends `@cloudflare/oxlint-config/vite-plus` 0.2.0 (`vite.config.ts:1`). `cf init` uses 0.3.0.
- This repo's lint makes `functional/no-class` an error (`vite.config.ts:39`). A Durable Object must be `class … extends DurableObject`, so the Worker's DO file needs an override like the one at `vite.config.ts:56-57`.

## 3. `cf workers types`

- It writes `.cloudflare/types/index.d.ts` next to `cloudflare.config.ts`, with the `Env` binding types and the Workers runtime types. Flags: `-o, --output`, `-c, --config`, `--include-runtime` (default true; `--no-include-runtime` leaves them out), `-m, --mode` (`npx cf workers types --help`; [projects, Generate types](https://developers.cloudflare.com/cf/projects/index.md#generate-types)). The Vite plugin writes the same file during `cf dev` and `cf build`.
- Generated header (observed):
  ```ts
  type __Config = import("cf/config").UnwrapConfig<
    typeof import("../../cloudflare.config").default
  >;
  type __WorkerConfig = import("cf/config").UnwrapConfig<__Config["worker"]>;
  type __Env = import("cf/config").InferEnv<__WorkerConfig>;
  declare namespace Cloudflare {
    interface GlobalProps {
      mainModule: import("cf/config").InferMainModule<__WorkerConfig>;
      durableNamespaces: import("cf/config").InferDurableNamespaces<__WorkerConfig>;
    }
    interface Env extends __Env {}
  }
  interface Env extends Cloudflare.Env {}
  // Runtime types generated with workerd@1.20261210.1 2026-12-16 nodejs_compat
  ```
- `Env` is a global type. Use it as `new Hono<{ Bindings: Env }>()`, `ExportedHandler`, or `import { env } from "cloudflare:workers"`. Text bindings get literal types (`"World"`) and secrets get `string` ([cloudflare-config, Declare bindings](https://developers.cloudflare.com/cf/projects/cloudflare-config/index.md#declare-bindings)).
- TypeScript wildcards skip dot-folders, so `tsconfig.json` must list the folder: `"include": ["src", "test", "cloudflare.config.ts", ".cloudflare/types"]`. It also needs `allowImportingTsExtensions` for the `./src/index.ts` import. `cf init` adds `"types": ["@cloudflare/vitest-plugin/types"]` ([cloudflare-config](https://developers.cloudflare.com/cf/projects/cloudflare-config/index.md#declare-bindings); observed `tsconfig.json`).
- `cf init`'s `.gitignore` ignores `.cloudflare/`, so CI must run `cf workers types` before the type check. That is what `cf init`'s `typecheck` script does. Observed: `pnpm run typecheck` passed with the Hono, DO and viem code.

## 4. Set a secret on a deployed Worker

```sh
cf workers secrets update <SECRET_NAME> --worker <WORKER_NAME>
echo "$SECRET_VALUE" | cf workers secrets update <SECRET_NAME> --worker <WORKER_NAME> --type secret_text   # CI
```

- In a terminal, it prompts for the type and a masked value. The command creates a new Worker version with the secret ([reference, Secrets](https://developers.cloudflare.com/cf/wrangler/reference/index.md#secrets); `npx cf workers secrets update --help`). `--text <value>` also exists but puts the value in shell history.
- Other ways: `cf deploy --secrets-file <PATH>` (JSON or `.env` format) uploads secrets with the version ([projects, Deploy](https://developers.cloudflare.com/cf/projects/index.md#deploy)). The group also has `list`, `get`, `delete` and `bulk-edit`.

## 5. Durable Objects SQLite API

- Base class: `import { DurableObject } from "cloudflare:workers"`, with `constructor(ctx: DurableObjectState, env: Env)` calling `super(ctx, env)`. `this.ctx` and `this.env` are class properties ([invoke methods](https://developers.cloudflare.com/durable-objects/best-practices/create-durable-object-stubs-and-send-requests/index.md)).
- Public methods are RPC methods. Calls through a stub are always async, take and return serializable types, and rethrow exceptions to the caller without a stack trace (same page). Observed: a synchronous `add(): number` is awaited as `Promise<number>` on the stub.
- `ctx.storage.sql.exec(query: string, ...bindings: any[]): SqlStorageCursor` with `?` placeholders. A query can hold several statements, and bindings apply to the last one. The cursor has `toArray()`, `one()` (throws unless exactly one row), `raw()`, `next()`, `columnNames`, `rowsRead` and `rowsWritten`. `exec` can't run `BEGIN` or `SAVEPOINT`; use `ctx.storage.transactionSync(cb)` instead. Consume a cursor before the next `await`. Numbers lose precision past 2^53 ([SQLite storage API](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/index.md#exec)).
- `rowsWritten` counts index rows as well. Observed: one `INSERT` into a table with a `TEXT PRIMARY KEY` returned `rowsWritten === 2`.
- Stubs: `namespace.getByName(name, { locationHint?, retry? })` returns a stub at once. `retry` is `{ maxRetries 0–10 (default 4), timeoutMs 500–60000 (default 10000) }`. `idFromName` plus `get` still exist ([namespace](https://developers.cloudflare.com/durable-objects/api/namespace/index.md#getbyname)).
- Schema: `ctx.blockConcurrencyWhile(async () => …)` in the constructor holds every other event until it finishes, which is the documented place for schema migrations. It has a 30 s timeout, and if the callback throws, the object is reset. Outside the constructor you rarely need it, because SQLite calls are synchronous ([state](https://developers.cloudflare.com/durable-objects/api/state/index.md#blockconcurrencywhile)).
- Shape that ran under `cf dev` and `vp test` (observed):
  ```ts
  export class Keys extends DurableObject {
    constructor(ctx: DurableObjectState, env: Env) {
      super(ctx, env);
      ctx.blockConcurrencyWhile(async () => {
        ctx.storage.sql.exec(
          "CREATE TABLE IF NOT EXISTS keys (hash TEXT PRIMARY KEY, owner TEXT NOT NULL)",
        );
      });
    }
    owner(hash: string): string | null {
      return (
        this.ctx.storage.sql
          .exec<{ owner: string }>("SELECT owner FROM keys WHERE hash = ?", hash)
          .toArray()[0]?.owner ?? null
      );
    }
  }
  // Hono route: await c.executionCtx.exports.Keys.getByName("global").owner(hash)
  ```

## 6. Testing

- `@cloudflare/vitest-pool-workers` is deprecated on npm: "has been renamed to `@cloudflare/vitest-plugin`. This package will not receive future updates." 0.23.0 peers on `vitest ^4.1.0` and pulls in `wrangler` 4.124.0 (`npm view @cloudflare/vitest-pool-workers@0.23.0`; its README). Migrate with `npx @cloudflare/codemods vitest:pool-workers-to-vitest-plugin`. 0.23.0 does not fit the Vitest 5.1.2 that Vite+ ships.
- Use `@cloudflare/vitest-plugin` 1.13.0. It peers on `vitest ^4.1.0 || ^5.0.0` (`npm view @cloudflare/vitest-plugin`). The API is the Vite plugin `cloudflareTest(options | (ctx) => options)`, and `defineWorkersConfig` is gone. Options: `config: boolean | string` (for `cloudflare.config.ts`), `wrangler: { configPath, environment }`, `main`, `miniflare`, `remoteBindings` (default true), `additionalExports`, `containers` (`@cloudflare/vitest-plugin/dist/pool/index.d.mts:6-96`; [configuration](https://developers.cloudflare.com/workers/testing/vitest-integration/configuration/index.md)). For offline CI, set `remoteBindings: false` ([vitest integration](https://developers.cloudflare.com/workers/testing/vitest-integration/index.md#run-tests-offline-in-ci)).
- Vite+ 1.10.0 bundles Vitest 5.1.2 (`node_modules/vite-plus/package.json:366`; `node_modules/vite-plus/docs/guide/test.md`). `vp test` resolves Vitest from `vite-plus` first, then from the project (same file).
- Test APIs: `import { env, exports } from "cloudflare:workers"`, then `exports.default.fetch(url, init)`. `SELF` is deprecated. `cloudflare:test` provides `runInDurableObject`, `runDurableObjectAlarm`, `listDurableObjectIds`, `evictDurableObject`, `reset` and others. Storage is isolated per test file (`@cloudflare/vitest-plugin/types/cloudflare-test.d.ts:5-140`; [vitest integration](https://developers.cloudflare.com/workers/testing/vitest-integration/index.md)).
- Observed: `vp test` run inside the Worker package passed 3 tests. One drove Hono through `exports.default.fetch` and hit the SQLite DO. One used `runInDurableObject(exports.Keys.getByName("t"), (instance: Keys, state) => …)`. One ran viem. Typing `runInDurableObject` needs a typed stub: `exports.Keys` type-checks, while a string-`worker` `bindings.durableObject` stub does not.
- In a workspace, the root `vp test` with a plain `include` that matches the Worker's tests runs them in Node. Observed: they failed with `Cannot find package 'cloudflare:workers'`. This repo's root `test.include` has `packages/*/test/**/*.test.ts` (`vite.config.ts:120`), so a Worker package under `packages/` needs to be excluded there.
- Observed, not explained: listing the Worker package in the root's `test.projects` collected "0 test" for every Worker file, even a trivial one. Each of these forms failed: a file path to `vitest.config.ts`, a directory path, and an inline `{ extends, root }`. Changing `sharedViteServer`, using plain `vitest run`, and moving to plugin 1.13.0 did not help. Upstream uses root `projects: ["*/vitest.*config.*ts"]` with plain Vitest ([workers-sdk fixture](https://github.com/cloudflare/workers-sdk/blob/main/fixtures/vitest-plugin-examples/vitest.config.ts)), so treat this as unresolved. What worked: `vp -C packages/<worker> test`, or `vp test` run in the package.
- Fallbacks Cloudflare and Hono document: call `worker.fetch(request, fakeEnv)` with fake bindings, or use `withEnv(fakeEnv, fn)` from `cloudflare:workers` when code imports `env` ([vitest integration](https://developers.cloudflare.com/workers/testing/vitest-integration/index.md#test-federated-credentials-and-oidc-tokens-offline)). Hono's `app.request(path, init, env)` takes `env` as its third argument, so you can pass a fake DO stub ([Hono testing](https://hono.dev/docs/guides/testing)). Hono itself recommends `@cloudflare/vitest-plugin` (same page). Either fallback runs in Node under the root `vp test`, but it does not touch real SQLite. Code that imports `cloudflare:workers` (the `DurableObject` class) can't load in Node.

## 7. viem on Workers and limits for waiting on a receipt

- viem's main entry needs no Node built-ins under the `workerd`/`worker`/`browser` conditions, because `isows` maps `workerd` to the native WebSocket (`isows/package.json:26`). Observed: an esbuild bundle of `createPublicClient` + `http` + `waitForTransactionReceipt` had no `node:` imports. Without those conditions it pulled `ws` and failed. With `nodejs_compat` removed, the Worker still built, and in workerd it ran `keccak256` and `createPublicClient(...).getChainId()`, which failed with `HttpRequestError` against a closed port as expected. So `nodejs_compat` is not needed for viem's HTTP client. Only `viem/node` and IPC import `node:` modules (`viem/_esm/utils/rpc/ipc.js:1`).
- viem's default `pollingInterval` is `min(max(floor(blockTime / 2), 500), 4000)` ms (`viem/clients/createClient.ts:322`). Base Sepolia's `blockTime` is 200 ms (`viem/chains/definitions/baseSepolia.ts:11`), so it polls every 500 ms (observed). `waitForTransactionReceipt` defaults to a 180 s `timeout` and `retryCount` 6 (`viem/actions/public/waitForTransactionReceipt.ts:211-214`). The `http` transport has a 10 s per-request timeout (`viem/clients/transports/http.ts:128`).
- Workers limits ([limits](https://developers.cloudflare.com/workers/platform/limits/index.md)):
  - An HTTP request has no wall-clock limit while the client stays connected. When the client disconnects, pending work may be cancelled. `ctx.waitUntil()` extends work by 30 s at most. Runtime updates give in-flight requests up to 20 min.
  - CPU time: 10 ms on Free, 30 s by default on Paid (up to 5 min with `limits.cpuMs`). Waiting on `fetch` does not count as CPU time.
  - Subrequests per invocation: 50 on Free, 10,000 on Paid (configurable). Each JSON-RPC `fetch` counts. At a 500 ms polling interval, a Free-plan Worker runs out after about 25 s of polling.
  - Six connections at once can be waiting for response headers.
  - DO RPC and HTTP calls have no wall-time limit while the caller stays connected. DO alarms are limited to 15 min.

## 8. Hashing API keys and constant-time comparison

- `crypto.subtle.digest("SHA-256", data)` is supported, along with SHA-1, SHA-384, SHA-512 and MD5 ([Web Crypto](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/index.md#supported-algorithms)). Observed: `crypto.subtle.digest("SHA-256", new TextEncoder().encode(key))` ran in the DO test.
- `crypto.subtle.timingSafeEqual(a: ArrayBuffer | TypedArray, b: ArrayBuffer | TypedArray): boolean` is a Workers extension ([Web Crypto](https://developers.cloudflare.com/workers/runtime-apis/web-crypto/index.md#timingsafeequal)). It throws when lengths differ, and it is not constant-time with respect to length. Don't return early on a length mismatch. Compare the input with itself and negate the result, which Cloudflare shows in a Hono middleware example ([timing attacks example](https://developers.cloudflare.com/workers/examples/protect-against-timing-attacks/index.md)):
  ```ts
  const lengthsMatch = userValue.byteLength === secretValue.byteLength;
  const isEqual = lengthsMatch
    ? crypto.subtle.timingSafeEqual(userValue, secretValue)
    : !crypto.subtle.timingSafeEqual(userValue, userValue);
  ```
- Comparing two SHA-256 digests (always 32 bytes) avoids the length issue. If you look up by hash (`WHERE hash = ?`), no secret is compared in JS.

## Sources

- https://developers.cloudflare.com/cf/llms.txt
- https://developers.cloudflare.com/cf/projects/index.md
- https://developers.cloudflare.com/cf/projects/cloudflare-config/index.md
- https://developers.cloudflare.com/cf/get-started/first-worker/index.md
- https://developers.cloudflare.com/cf/wrangler/reference/index.md
- https://developers.cloudflare.com/workers/vite-plugin/vite-plus/index.md
- https://developers.cloudflare.com/workers/configuration/secrets/index.md
- https://developers.cloudflare.com/workers/configuration/compatibility-flags/index.md
- https://developers.cloudflare.com/workers/runtime-apis/context/index.md
- https://developers.cloudflare.com/workers/testing/vitest-integration/index.md
- https://developers.cloudflare.com/workers/testing/vitest-integration/configuration/index.md
- https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/index.md
- https://developers.cloudflare.com/durable-objects/api/namespace/index.md
- https://developers.cloudflare.com/durable-objects/api/state/index.md
- https://developers.cloudflare.com/durable-objects/best-practices/create-durable-object-stubs-and-send-requests/index.md
- https://developers.cloudflare.com/workers/platform/limits/index.md
- https://developers.cloudflare.com/workers/runtime-apis/web-crypto/index.md
- https://developers.cloudflare.com/workers/examples/protect-against-timing-attacks/index.md
- https://github.com/cloudflare/workers-sdk/blob/main/fixtures/vitest-plugin-examples/vitest.config.ts
- https://hono.dev/docs/guides/testing
- npm packages: `cf@1.2.0` (`dist/config.d.mts`, `--help` output), `@cloudflare/config@1.3.0` (`dist/public-sxv8fecx.d.mts`), `@cloudflare/vitest-plugin@1.13.0` (`dist/pool/index.d.mts`, `types/cloudflare-test.d.ts`), `@cloudflare/vitest-pool-workers@0.23.0` (README, npm metadata), `viem@2.58.14`, `isows`
- Repo: `node_modules/vite-plus/docs/guide/monorepo.md`, `node_modules/vite-plus/docs/guide/test.md`, `node_modules/vite-plus/package.json`, `vite.config.ts`, `pnpm-workspace.yaml`
