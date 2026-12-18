# The Facilitator Worker signs Owners in for the website

The website (`packages/website`) is a static app on Workers Static Assets. The Ray backend that it calls for sign-in, API keys and Unified Wallets is part of the Facilitator Worker, because the `Owner` Durable Object that holds the API keys lives there (ADR 0009). The Worker serves SEP-10 at `GET /auth` and `POST /auth`, and the Owner's routes under `/owner`. `POST /auth` answers with a one-hour JWT (HS256, `sub` is the Owner's G… address), which the website sends as `Authorization: Bearer`. Only `WEBSITE_ORIGIN` gets CORS headers. These routes replace the `SEED_TOKEN` route, as ADR 0009 planned. The x402 routes still need an API key, and the Owner's routes need a session instead.

The Owner proves control of its account's master key. Ray checks the signature against the G… address in the challenge and doesn't read the account from the network, so signing in works for an account that isn't funded yet.

## Considered Options

- **A website Worker that binds to the Facilitator's `Owner` class by script name:** rejected for now. We tried it. `cf` types such a binding only from the other Worker's definition, and that pulls the Facilitator's source into the website's type check, where the global `Env` is the website's. A local dev session also needs the Facilitator as an auxiliary Worker in the website's Vite config, which can't import the Facilitator's `cloudflare.config.ts`.
- **A session cookie:** rejected. The website and the Facilitator have different origins, and a bearer token needs no CSRF defence.
- **Checking the account's signers and thresholds on Horizon:** rejected. It needs a network call, and it fails for an account that isn't funded. An account whose master key has weight 0 can't sign in.

## Consequences

- The Facilitator's secrets grow by `SEP10_SIGNING_KEY` (Stellar secret key) and `SESSION_SECRET`. `HOME_DOMAIN` and `WEBSITE_ORIGIN` are plain values.
- A stolen session can issue and revoke API keys for one hour. It can't move money, which needs the Owner's own signature on a Withdrawal.
- The Relayer's quote, submit and status routes can join the Owner's routes later, or move to a backend Worker of their own, with the `Owner` Durable Object.
