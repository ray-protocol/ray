# The SDK throws at its public surface and takes the Facilitator's URL

`accepts()` throws a `TaggedError` (`UnknownEnvError`, `NoRayChainError`, `FacilitatorSupportedError`) when it can't build options, as issue #4 asks. A Seller calls it once while building its routes, so a throw stops a misconfigured server before it starts. Inside, the work returns a `Result`. Only `accepts.ts` may throw (`THROWS_AT_PUBLIC_API` in `vite.config.ts`).

`createFacilitator({ apiKey, url })` takes the Facilitator's URL. Ray's Facilitator has no public address yet, and `HTTPFacilitatorClient` falls back to `https://x402.org/facilitator`, so a default would send the Seller's API key to a third party. Once the Facilitator is deployed, `url` gets that address as its default, and the call becomes `createFacilitator({ apiKey })` as in `docs/ray.md`.

## Considered Options

- **Returning a `Result` from `accepts()`:** rejected. The stock route config takes the options directly (`accepts: await accepts(…)`), and a Seller's server has no use for a failure value at startup.
- **`Result.unwrap()` instead of `throw`:** rejected. It throws a `Panic` that wraps the error, so a caller can't match on `_tag`.

## Consequences

- `accepts()` returns a plain array, which fits `RouteConfig.accepts` without a copy.
- A failed `getSupported()` is not cached, so a later `accepts()` asks again. A successful answer is kept for the life of the process.
