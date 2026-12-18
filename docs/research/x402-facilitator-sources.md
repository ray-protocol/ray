# x402 facilitator sources

Facts checked on Dec 18, 2026 against `@x402/core`, `@x402/evm`, `@x402/hono` and `@x402/fetch` 2.34.0 from npm (viem 2.58.14 resolved). Paths below are inside each package. Line numbers are from the ESM build (`dist/esm`). Code is bundled into chunks, so the chunk file names are specific to 2.34.0.

## 1. `HTTPFacilitatorClient` (`@x402/core/server`, also `@x402/core/http`)

- Signature: `constructor(config?: FacilitatorConfig)` (`core/dist/esm/x402Client-exsrN-xv.d.mts:130`).
- Config (`x402Client-exsrN-xv.d.mts:60`):
  ```ts
  interface FacilitatorConfig {
    url?: string; // default "https://x402.org/facilitator", trailing "/" stripped
    timeoutMs?: number; // default 90_000, per request, for each getSupported attempt too
    createAuthHeaders?: () => Promise<{
      verify?: Record<string, string>;
      settle?: Record<string, string>;
      supported?: Record<string, string>;
      bazaar?: Record<string, string>;
    }>;
  }
  ```
- `createAuthHeaders` is called once per request, and the client picks the key for that path: `"verify"`, `"settle"` or `"supported"`. A flat object such as `{ Authorization: "..." }` throws (`core/dist/esm/chunk-RW7RPMXT.mjs:657`).
- Default URL: `DEFAULT_FACILITATOR_URL = "https://x402.org/facilitator"` (`chunk-RW7RPMXT.mjs:343`).
- `getSupported(): Promise<SupportedResponse>`:
  ```ts
  type SupportedKind = {
    x402Version: number;
    scheme: string;
    network: Network;
    extra?: Record<string, unknown>;
  };
  type SupportedResponse = {
    kinds: SupportedKind[];
    extensions: string[];
    signers: Record<string, string[]>;
  };
  ```
  (`x402Client-exsrN-xv.d.mts:1508`.) It sends `GET {url}/supported` with `Content-Type: application/json` plus the `supported` auth headers. On a 429 it retries up to 3 attempts, honouring `Retry-After` and otherwise waiting 1 s then 2 s, capped at 30 s (`chunk-RW7RPMXT.mjs:598-650`). `extensions` defaults to `[]` and `signers` to `{}` when missing (`:394`).
- How errors surface. Every failure is thrown, never returned:
  - A non-2xx response whose JSON body has `isValid` throws `VerifyError` (fields `statusCode`, `invalidReason`, `invalidMessage`, `payer`). A body with `success` throws `SettleError` (fields `statusCode`, `errorReason`, `errorMessage`, `payer`, `transaction`, `network`, `extra`). Any other non-2xx body throws a plain `Error("Facilitator verify failed (<status>): …")` (`chunk-RW7RPMXT.mjs:524-538`, `:572-586`; classes in `chunk-2JTDTAJB.mjs:2-40`).
  - A 2xx body that isn't valid JSON or fails the zod schema throws `FacilitatorResponseError` (`chunk-RW7RPMXT.mjs:464-477`). A timeout throws `FacilitatorTimeoutError extends FacilitatorResponseError` (`:688`). A body over 1 MiB throws `ResponseBodyTooLargeError`.
  - `getSupported` non-2xx throws a plain `Error("Facilitator getSupported failed (<status>): …")`.
  - A 200 with `isValid: false` or `success: false` is returned normally and not thrown.

## 2. `x402ResourceServer` (`@x402/core/server`) and `@x402/hono`

- Signature: `constructor(facilitatorClients?: FacilitatorClient | FacilitatorClient[])` (`x402Client-exsrN-xv.d.mts:433`). It accepts one client or an array. With no argument, or an empty array, it uses `new HTTPFacilitatorClient()`, which points at x402.org (`chunk-RW7RPMXT.mjs:783-789`).
- `register(network: Network, server: SchemeNetworkServer): x402ResourceServer` takes one network per call, which may be a pattern such as `"eip155:*"`.
- `initialize(): Promise<void>` calls `getSupported()` on every client in order. For each `(x402Version, network, scheme)`, the first client that lists it wins ("earlier facilitators in the array get precedence"). A client that throws is logged with `console.warn` and skipped. If no kinds load at all, it throws `Error("Failed to initialize: no supported payment kinds loaded from any facilitator.")`. It then runs each scheme's `validateFacilitatorSupport` and throws `FacilitatorCapabilityError` on problems (`chunk-RW7RPMXT.mjs:1030-1076`).
- Per-payment routing (`invokeFacilitator`, `chunk-RW7RPMXT.mjs:2135-2175`) uses the client mapped for `(version, network, scheme)`. If none is mapped, it tries each client in order and keeps the first result that doesn't throw.
- `buildPaymentRequirements` throws `"Facilitator does not support <scheme> on <network>. Make sure to call initialize()…"` when the kind is not in the `/supported` cache (`chunk-RW7RPMXT.mjs:1124-1139`). So `initialize()` has to succeed before any 402 can be built.
- Network patterns: `*` becomes `.*` in a regex. An exact key is tried first, then patterns (`core/dist/esm/chunk-5NZ5Y6ZH.mjs:61-93`).
- Signature: `paymentMiddleware(routes: RoutesConfig, server: x402ResourceServer, paywallConfig?: PaywallConfig, paywall?: PaywallProvider, syncFacilitatorOnStart?: boolean = true): MiddlewareHandler` (`hono/dist/esm/index.d.mts:147`). It builds an `x402HTTPResourceServer`.
- Initialization timing. With `syncFacilitatorOnStart` true, `prepareHttpServer` calls `httpServer.initialize()` at the moment the middleware is created, not on the first request. Every paid request then awaits that promise, and a failed init is retried on the next request (`core/dist/esm/chunk-RW7RPMXT.mjs:2271-2296`; `hono/dist/esm/index.mjs:149-193`). If init throws a `FacilitatorResponseError`, the request gets 502 `{ error }`. Any other init error gives 500.
- With `syncFacilitatorOnStart` false, nothing calls `initialize()`. You must call `await server.initialize()` yourself, or `buildPaymentRequirements` throws.
- Hono reads the payment header from `payment-signature` or `x-payment`.
- Route types (`x402Client-exsrN-xv.d.mts:924-975`):
  ```ts
  interface PaymentOption {
    scheme: string;
    payTo: string | DynamicPayTo; // (ctx: HTTPRequestContext) => string | Promise<string>
    price: Price | DynamicPrice; // Price = Money | AssetAmount; Money = string | number
    network: Network; // `${string}:${string}`
    maxTimeoutSeconds?: number; // default 300 (chunk-RW7RPMXT.mjs:1152)
    extra?: Record<string, unknown>; // merged over the parsed price's extra
  }
  interface RouteConfig {
    accepts: PaymentOption | PaymentOption[];
    resource?;
    description?;
    mimeType?;
    serviceName?;
    tags?;
    iconUrl?;
    customPaywallHtml?;
    unpaidResponseBody?;
    settlementFailedResponseBody?;
    extensions?;
  }
  type RoutesConfig = Record<string, RouteConfig> | RouteConfig; // keys like "GET /path"; a bare RouteConfig means "*"
  type AssetAmount = { asset: string; amount: string; extra?: Record<string, unknown> };
  ```
  `PaymentOption` has no `asset` field. To use a non-default token, pass `price: { asset, amount, extra: { name, version } }` with `amount` in atomic units.
- How `ExactEvmScheme` (`@x402/evm/exact/server`, `evm/dist/esm/exact/server/index.mjs:19-160`) prices a route:
  - `parseMoney("$0.01")` strips `$` and an optional `USD` suffix. Another suffix (`"0.01 EURC"`) selects the default asset with that symbol.
  - Any parsers added with `registerMoneyParser(parser)` are tried next.
  - The fallback is `getDefaultAsset(network)[0]`, and the amount is `convertToTokenAmount(amount, decimals)`. So `"$0.01"` with 6 decimals becomes `"10000"`.
  - `extra` gets `{ name, version }` unless the asset is permit2-only without EIP-2612, plus `assetTransferMethod` if the asset table sets one.
  - A network with no default asset throws `"No default asset configured for network …"`.
- `registerExactEvmScheme(server, { networks? })` registers `"eip155:*"` when no networks are given (`exact/server/index.mjs:162`).
- Default assets for Ray's chains (`evm/dist/esm/chunk-EDQRFBH6.mjs:17`, `:157`, `:350`). All three are EIP-3009, so no `assetTransferMethod` is set:

  | Network          | Asset                                        | Decimals | `extra.name` | `extra.version` |
  | ---------------- | -------------------------------------------- | -------- | ------------ | --------------- |
  | `eip155:84532`   | `0x036CbD53842c5426634e7929541eC2318f3dCF7e` | 6        | `USDC`       | `2`             |
  | `eip155:421614`  | `0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d` | 6        | `USD Coin`   | `2`             |
  | `eip155:5042002` | `0x3600000000000000000000000000000000000000` | 6        | `USDC`       | `2`             |

## 3. `x402Facilitator` (`@x402/core/facilitator`)

- Signatures (`core/dist/esm/facilitator/index.d.mts:53-185`):
  ```ts
  constructor()                                                          // no args
  register(networks: Network | Network[], facilitator: SchemeNetworkFacilitator): x402Facilitator
  registerV1(networks: Network | Network[], facilitator: SchemeNetworkFacilitator): x402Facilitator
  registerExtension(extension: FacilitatorExtension): x402Facilitator
  getSupported(): { kinds: Array<{ x402Version: number; scheme: string; network: string; extra?: Record<string, unknown> }>; extensions: string[]; signers: Record<string, string[]> }   // sync
  verify(paymentPayload: PaymentPayload, paymentRequirements: PaymentRequirements): Promise<VerifyResponse>
  settle(paymentPayload: PaymentPayload, paymentRequirements: PaymentRequirements): Promise<SettleResponse>
  ```
- `register` with several networks in one namespace stores the pattern `"<ns>:*"`. `register(["eip155:84532","eip155:421614"], s)` therefore makes `s` handle every `eip155:` network on verify and settle, while `getSupported` lists only the two (`facilitator/index.mjs:363-405`).
- To pin a scheme to one chain, register one network per call.
- An unregistered `(scheme, network)` throws `Error("No facilitator registered for scheme: … and network: …")`. It does not return an `invalidReason` (`facilitator/index.mjs:314-330`).
- `getSupported().signers` is keyed by the scheme's `caipFamily` (`"eip155:*"`) and lists each scheme's `getSigners()` (`facilitator/index.mjs:144-182`).
- Hooks (`facilitator/index.d.mts:4-49`):
  ```ts
  onBeforeVerify(hook: (ctx: { paymentPayload; requirements }) => Promise<void | { abort: true; reason: string; message?: string }>)
  onAfterVerify(hook: (ctx: { paymentPayload; requirements; result: VerifyResponse }) => Promise<void>)
  onVerifyFailure(hook: (ctx: { paymentPayload; requirements; error: Error }) => Promise<void | { recovered: true; result: VerifyResponse }>)
  onBeforeSettle(hook: (ctx: { paymentPayload; requirements }) => Promise<void | { abort: true; reason: string; message?: string }>)
  onAfterSettle(hook: (ctx: { paymentPayload; requirements; result: SettleResponse }) => Promise<void>)
  onSettleFailure(hook: (ctx: { paymentPayload; requirements; error: Error }) => Promise<void | { recovered: true; result: SettleResponse }>)
  ```
- What an abort returns. A `beforeVerify` abort returns `{ isValid: false, invalidReason: reason, invalidMessage: message }` with no `payer`. A `beforeSettle` abort returns `{ success: false, errorReason: reason, errorMessage: message, transaction: "", network: requirements.network }` (`facilitator/index.mjs:184-196`, `:248-262`).
- The first abort wins. A before-hook that throws rejects the call, because it runs outside the try block. `after*` and `on*Failure` hooks that throw are only logged.
- `onVerifyFailure` and `onSettleFailure` run only when the scheme throws, not on `isValid: false`.
- Response types (`x402Client-exsrN-xv.d.mts:1481-1507`):
  ```ts
  type VerifyResponse = {
    isValid: boolean;
    invalidReason?: string;
    invalidMessage?: string;
    payer?: string;
    extensions?;
    extensionResponses?;
    extra?;
  };
  type SettleResponse = {
    success: boolean;
    errorReason?: string;
    errorMessage?: string;
    payer?: string;
    transaction: string;
    network: Network;
    amount?: string;
    extensions?;
    extensionResponses?;
    extra?;
  };
  ```
- Reason strings:
  - Core 2.34.0 has no shared reason enum. Core's own strings are `settlement_pending`, `settlement_preflight_failed`, `unsupported_payment_flow`, `unsupported_asset_transfer_method`, `before_verify_hook_error` and `extension_echo_mismatch`.
  - `unsupported_scheme`, `invalid_network`, `invalid_payload`, `invalid_scheme`, `invalid_x402_version`, `unexpected_verify_error`, `unexpected_settle_error` and `insufficient_funds` appear only in the spec's list (`specs/x402-specification-v2.md` §9) and in the example server. They are not in the package code.
  - The EVM reason strings are in `evm/dist/esm/chunk-2KEGEFRX.mjs:2-64`. They include `invalid_exact_evm_payload_recipient_mismatch`.
  - The spec's `invalid_exact_evm_payload_signature` differs from the code's `invalid_exact_evm_signature`.
- HTTP server adapter. Core ships none for a facilitator: no `/verify`, `/settle` or `/supported` routes. The repo's `examples/typescript/facilitator/basic/index.ts` wires Express by hand:
  - `POST /verify` reads `{ paymentPayload, paymentRequirements }` from the body. Missing fields get 400 `{ error }`.
  - If `getSupported().kinds` lacks the kind, it answers 200 `{ isValid: false, invalidReason: "unsupported_scheme" }`.
  - Otherwise it returns `res.json(await facilitator.verify(...))`. A thrown error gives 500 `{ error }`.
  - `/settle` is the same with `settle`. `GET /supported` returns `res.json(facilitator.getSupported())`.
- What `HTTPFacilitatorClient` sends (`chunk-RW7RPMXT.mjs:503-597`):
  ```
  POST {url}/verify   (and POST {url}/settle)
  Content-Type: application/json  (+ auth headers for that path)
  {"x402Version": paymentPayload.x402Version, "paymentPayload": <PaymentPayload>, "paymentRequirements": <PaymentRequirements>}
  ```
  BigInts are stringified. Redirects are followed.
- What it expects back: on 2xx, a JSON `VerifyResponse` (`isValid` boolean required) or `SettleResponse` (`success` boolean, `transaction` string and `network` string required). Any non-2xx status is an error (`!response.ok`), handled as in §1.
- On the resource-server side, a thrown `VerifyError` or plain `Error` becomes a 402 with the message in `error`. A `FacilitatorResponseError` is rethrown, and Hono turns it into a 502 (`chunk-RW7RPMXT.mjs:2887-2900`).
- The x402 spec has `/verify` answer 200 with `isValid: false` for an invalid payment (§7.1). The reference example does the same.

## 4. `@x402/evm` facilitator

- Signature: `new ExactEvmScheme(signer: FacilitatorEvmSigner, config?: ExactEvmSchemeConfig)` from `@x402/evm/exact/facilitator` (`evm/dist/esm/exact/facilitator/index.d.mts:6-52`). The config fields:
  - `eip6492AllowedFactories?: string[]`, default `[]`, which denies counterfactual-wallet deployment.
  - `simulateInSettle?: boolean`, default `false`.
  - `pendingSettlementStore?: PendingSettlementStore`, which defaults to in-memory.
- The scheme has `scheme = "exact"` and `caipFamily = "eip155:*"`. `getExtra()` returns `undefined`, and `getSigners()` returns `signer.getAddresses()`.
- `registerExactEvmScheme(facilitator, { signer, networks, eip6492AllowedFactories?, simulateInSettle? })` also calls `registerV1` on every v1 network with the same signer (`exact/facilitator/index.mjs:964-980`).
- The signer interface (`evm/dist/esm/signer-lR200mAe.d.mts:67-158`):
  ```ts
  type FacilitatorEvmSigner = {
    getAddresses(): readonly `0x${string}`[];
    readContract(args: { address; abi; functionName; args?; account? }): Promise<unknown>;
    verifyTypedData(args: {
      address;
      domain;
      types;
      primaryType;
      message;
      signature;
    }): Promise<boolean>;
    writeContract(args: {
      address;
      abi;
      functionName;
      args;
      gas?: bigint;
      dataSuffix?: `0x${string}`;
    }): Promise<`0x${string}`>;
    sendTransaction(args: { to; data }): Promise<`0x${string}`>;
    waitForTransactionReceipt(args: {
      hash;
      timeout?: number;
    }): Promise<{ status: string; logs?: readonly Log[] }>;
    getCode(args: { address }): Promise<`0x${string}` | undefined>;
    simulateCalls?(args: { account; calls }): Promise<{ results }>;
  };
  ```
- Calls the exact v2 path actually makes:
  - `getCode` on the asset and on the payer.
  - `readContract`: ERC-1271 `isValidSignature`, an `eth_call` simulation of `transferWithAuthorization`, and Multicall3 `tryAggregate` at `0xcA11bde05977b3631167028862bE2a173976CA11` for diagnostics.
  - `writeContract` for `transferWithAuthorization`.
  - `sendTransaction`, only for an ERC-6492 factory deployment.
  - `waitForTransactionReceipt`.
  - `verifyTypedData` is never called anywhere in `@x402/evm` 2.34.0. EOA signatures are recovered locally with viem `recoverAddress`.
- Signature: `toFacilitatorEvmSigner(client: Omit<FacilitatorEvmSigner, "getAddresses" | "waitForTransactionReceipt"> & { address; waitForTransactionReceipt }, { confirmationTimeoutMs? })`, exported from `@x402/evm` (`signer-lR200mAe.d.mts:194`; `evm/dist/esm/index.mjs:124-133`).
  - It wraps `address` as `getAddresses: () => [address]`.
  - It forces `timeout: confirmationTimeoutMs` on every receipt wait. The default is 180_000 ms.
  - A receipt-wait failure returns `settlement_pending` with the tx hash.
- One chain per signer. No signer method takes a chain ID, and verify never checks that the signer's chain matches `requirements.network`. The EIP-712 domain `chainId` comes from `requirements.network`, but reads and writes go to whatever chain the viem client is on.
- So a multi-chain facilitator needs one viem client, signer and `ExactEvmScheme` per chain, each registered with a single network: `facilitator.register("eip155:5042002", new ExactEvmScheme(arcSigner))`, and so on. The official example builds the signer from `createWalletClient({ account, chain: baseSepolia, transport: http() }).extend(publicActions)`.
- Setting `maxFeePerGas` for one chain. The scheme calls `writeContract({ address, abi, functionName, args, dataSuffix })` and `sendTransaction({ to, data })` with no fee fields. Either option below works for Arc's 20 gwei floor:
  - Wrap the methods on that chain's signer, for example `writeContract: (a) => wallet.writeContract({ ...a, maxFeePerGas, maxPriorityFeePerGas })`.
  - Give that chain's viem client a chain with `fees.estimateFeesPerGas` or `fees.baseFeeMultiplier` (`viem/_types/types/chain.d.ts:149-172`).
  - viem's `arcTestnet` (id 5042002) defines no `fees` (`viem/_esm/chains/definitions/arcTestnet.js`).
- What `verify` checks for EIP-3009, in order (`exact/facilitator/index.mjs:110-331`; helpers in `chunk-I7452JHC.mjs`, `chunk-PWPYUYWJ.mjs`, `chunk-OJSUVPYT.mjs`):
  1. Payload shape: `invalid_exact_evm_payload`, with detail in `invalidMessage`.
  2. `payload.accepted.scheme` and `requirements.scheme` are both `"exact"`: `invalid_exact_evm_scheme`.
  3. `requirements.extra.name` and `requirements.extra.version` are present: `invalid_exact_evm_missing_eip712_domain`.
  4. `payload.accepted.network === requirements.network`: `invalid_exact_evm_network_mismatch`.
  5. The payer `getCode` succeeds: `invalid_exact_evm_failed_to_verify_signature`.
  6. A plain ECDSA signature has low S: `invalid_exact_evm_non_canonical_signature`.
  7. An ERC-6492 wrapper with an undeployed payer has an allowed factory: `eip6492_factory_not_allowed`.
  8. The signature is valid. Without payer code it uses ECDSA recover, with code it uses ERC-1271: `invalid_exact_evm_signature`.
  9. `authorization.to === requirements.payTo`: `invalid_exact_evm_payload_recipient_mismatch`.
  10. `validBefore >= now + 6`: `invalid_exact_evm_payload_authorization_valid_before`.
  11. `validAfter <= now`: `invalid_exact_evm_payload_authorization_valid_after`.
  12. `requirements.amount` is a uint256 string: `invalid_exact_evm_required_amount`.
  13. `authorization.value === requirements.amount` exactly: `invalid_exact_evm_payload_authorization_value_mismatch`.
  14. The asset has code: `asset_not_deployed_contract`. This result is cached for 15 min.
  15. An `eth_call` simulation of `transferWithAuthorization` succeeds. A failure maps to one of `invalid_exact_evm_nonce_already_used`, `invalid_exact_evm_insufficient_balance`, `invalid_exact_evm_token_name_mismatch`, `invalid_exact_evm_token_version_mismatch`, `invalid_exact_evm_eip3009_not_supported` or `invalid_exact_evm_transaction_simulation_failed`.
- What `verify` doesn't check:
  - That `requirements.asset` is a known USDC. Any contract that passes the simulation is accepted.
  - That `payTo` has code. It only compares addresses.
  - Whether `payload.accepted` matches `requirements` on asset, amount or payTo. The resource server's `findMatchingRequirements` does that.
- `settle` runs the same verify again without simulation unless `simulateInSettle` is set. It then calls `transferWithAuthorization` and checks that the receipt has a matching `Transfer(from, to, value)` log on the asset. A mismatch gives `invalid_exact_evm_transfer_event_mismatch`, a revert gives `invalid_exact_evm_transaction_failed`, and a receipt timeout gives `settlement_pending` (`exact/facilitator/index.mjs:332-494`).
- A payload with `permit2Authorization` is routed to Permit2 (`isPermit2Payload`, `evm/dist/esm/chunk-XE4FB4AB.mjs:92`). The Permit2 path checks the spender is the x402 Permit2 proxy, `witness.to === payTo`, the deadline and validAfter, that the amount and token match, the asset code, the signature, and a simulation. Its reasons are the `permit2_*` and `invalid_permit2_*` strings.
- The client picks Permit2 only when `requirements.extra.assetTransferMethod === "permit2"`. None of the three Ray chains sets it.

## 5. `@x402/fetch` client

- Signatures (`fetch/dist/esm/index.d.mts:42-50`):
  ```ts
  wrapFetchWithPayment(fetch: typeof globalThis.fetch, client: x402Client | x402HTTPClient): (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>
  wrapFetchWithPaymentFromConfig(fetch: typeof globalThis.fetch, config: x402ClientConfig): (input, init?) => Promise<Response>
  ```
- `x402Client` (`x402Client-exsrN-xv.d.mts:2023-2111`):
  ```ts
  constructor(paymentRequirementsSelector?: SelectPaymentRequirements)   // default: (v, accepts) => accepts[0]
  static fromConfig(config: x402ClientConfig): x402Client
  register(network: Network, client: SchemeNetworkClient): x402Client
  registerPolicy(policy: PaymentPolicy): x402Client
  setSpendControls(controls: SpendControls | false): x402Client
  type SelectPaymentRequirements = (x402Version: number, paymentRequirements: PaymentRequirements[]) => PaymentRequirements;
  type PaymentPolicy = (x402Version: number, paymentRequirements: PaymentRequirements[]) => PaymentRequirements[];
  interface x402ClientConfig { schemes: { network: Network; client: SchemeNetworkClient; x402Version?: number }[]; policies?: PaymentPolicy[]; spendControls?: SpendControls | false; paymentRequirementsSelector?: SelectPaymentRequirements }
  ```
- EVM client scheme. Signature: `new ExactEvmScheme(signer: ClientEvmSigner, options?: { rpcUrl?: string } | Record<number, { rpcUrl?: string }>)` from `@x402/evm/exact/client` (`evm/dist/esm/scheme-KENyuacb.d.mts:33`).
  - A viem `privateKeyToAccount(...)` satisfies `ClientEvmSigner`, which needs `address` and `signTypedData`.
  - One account signs for every chain, because the EIP-712 `chainId` comes from `requirements.network`.
  - `validBefore = now + maxTimeoutSeconds` and `validAfter = "0"`.
  - Example: `new x402Client().register("eip155:5042002", new ExactEvmScheme(account))`. `registerExactEvmScheme(client, { signer, networks?, policies?, paymentRequirementsSelector? })` registers `eip155:*` by default.
- How the client picks an option (`core/dist/esm/client/index.mjs:436-520`):
  1. Keep only accepts with a registered `(scheme, network)`.
  2. Drop unknown `paymentFlow` values and empty `asset`.
  3. Apply spend controls. By default only `findDefaultAsset` assets pass, capped at `"$1"` per payment (`client/index.mjs:20`).
  4. Run the policies in order.
  5. Prefer the authorization flow.
  6. Call the selector.
- To force one network, register only that network, or `registerPolicy((v, r) => r.filter(x => x.network === "eip155:5042002"))`, or pass a selector. A non-default asset needs `spendControls.allowedAssets` or `spendControls: false`.
- The wrapper sends the `PAYMENT-SIGNATURE` header. It throws `"Payment already attempted"` if the request already carried `PAYMENT-SIGNATURE` or `X-PAYMENT`.

## 6. Cloudflare Workers

- These subpaths import no Node built-ins: core, `@x402/hono`, `@x402/fetch`, and `@x402/evm`'s `exact/*` and root. They use `globalThis.fetch`, `AbortSignal.timeout`, `TextDecoder`, `btoa`/`atob` and `globalThis.crypto`. The external imports are `zod`, `viem` and `hono/route`.
- Node-only code lives only in `@x402/evm/batch-settlement/{client,server}/file-storage`, which uses `fs/promises`, `path`, `crypto` and `process.pid` (`evm/dist/esm/chunk-3632HGL3.mjs:2`, `batch-settlement/server/file-storage.mjs:17`).
- Core references `process.exit(1)`, but only when background init fails with `FacilitatorCapabilityError` or `RouteConfigurationError` (`core/dist/esm/chunk-RW7RPMXT.mjs:3490-3495`). Without `nodejs_compat`, that line would throw a `ReferenceError` inside a promise.
- `paymentMiddleware(...)` with the default `syncFacilitatorOnStart` calls `fetch(".../supported")` immediately. Workers forbid `fetch()` in global scope ([Workers fetch docs](https://developers.cloudflare.com/workers/runtime-apis/fetch/)). So either build the middleware lazily inside a handler, or pass `false` and `await server.initialize()` inside a request.
- `@x402/hono` dynamically imports `@x402/extensions/bazaar` only when a route declares `extensions.bazaar`.

## 7. Live `https://x402.org/facilitator/supported`

- Fetched Dec 18, 2026, HTTP 200. The EVM kinds are all Base Sepolia only:
  - v2 `exact` on `eip155:84532`.
  - v2 `upto` on `eip155:84532`, with `facilitatorAddress 0xd407e409E34E0b9afb99EcCeb609bDbcD5e7f1bf`.
  - v2 `batch-settlement` on `eip155:84532`.
  - v1 `exact` on `base-sepolia`.
- There is no Arbitrum Sepolia (`eip155:421614`) and no Arc (`eip155:5042002`).
- The response also lists `solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1`, `algorand:…`, `aptos:2`, `stellar:testnet` (`areFeesSponsored: true`), `hedera:testnet`, `xrpl:1` and v1 `solana-devnet`.
- `extensions`: `builder-code`, `eip2612GasSponsoring`, `erc20ApprovalGasSponsoring`. The EVM signer is `0xd407e409E34E0b9afb99EcCeb609bDbcD5e7f1bf`.

## Sources

- npm tarballs `@x402/core@2.34.0`, `@x402/evm@2.34.0`, `@x402/hono@2.34.0`, `@x402/fetch@2.34.0` (`dist/esm`), and `viem@2.58.14`.
- [x402 repo](https://github.com/x402-foundation/x402): [`specs/x402-specification-v2.md`](https://github.com/x402-foundation/x402/blob/main/specs/x402-specification-v2.md) §7 and §9 on `main`, and [`examples/typescript/facilitator/basic/index.ts`](https://github.com/x402-foundation/x402/blob/main/examples/typescript/facilitator/basic/index.ts) on `main`. The repo has no npm-version tag for 2.34.0, so these may be newer than the packages.
- https://x402.org/facilitator/supported (live GET, Dec 18, 2026).
- [Cloudflare Workers fetch](https://developers.cloudflare.com/workers/runtime-apis/fetch/) on calls in global scope.
