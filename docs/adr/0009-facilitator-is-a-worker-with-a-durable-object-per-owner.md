# Ray's Facilitator is a Worker with a Durable Object per Owner

Ray's Facilitator is a Cloudflare Worker (`packages/facilitator`) that runs the stock `@x402/core` facilitator. Each Owner is one SQLite Durable Object, named by its G… address, that holds the SHA-256 of each API key it was issued. An API key is `ray_sk_<Owner>_<secret>`, with a 32-byte random secret in lowercase base32, so the Worker finds the right Durable Object from the key alone. Until the website signs Owners in (SEP-10), keys come from `POST /owners/:owner/api-keys`, which only accepts `SEED_TOKEN`. ADR 0011 replaces that route.

The Durable Object class is the one class besides `TaggedError`s that the lint allows (`DURABLE_OBJECTS` in `vite.config.ts`), because Workers only run a Durable Object that extends `DurableObject`.

## Considered Options

- **One shared index of key hashes (KV, D1 or a single Durable Object):** rejected. The API key belongs to the Owner (GLOSSARY), and the Owner is also where the later per-Owner limits live, such as 3 Unified Wallets. A single Durable Object would serve every request in one place.
- **An API key that doesn't name the Owner:** rejected. The Worker would need that shared index to find the Owner.
- **A seed command that writes the Durable Object directly:** rejected. That works only against `cf dev`'s local storage. The route also works on a deployed Worker.

## Consequences

- The Owner is visible inside its API key. The key is a secret, so this reveals nothing to someone who doesn't already hold it.
- A request with a made-up Owner reaches a Durable Object, but `hasApiKey` writes nothing, so it creates no storage.
- Whoever holds `SEED_TOKEN` can issue a key for any Owner, and so spend Ray's gas on payments to that Owner's Receiving addresses. The website replaces the route with SEP-10 sign-in.
