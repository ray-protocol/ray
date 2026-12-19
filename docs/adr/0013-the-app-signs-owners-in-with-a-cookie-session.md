# The app signs Owners in with a cookie session and calls core from server functions

The website (`apps/app`) is a TanStack Start app on a Worker. It signs the Owner in itself: the browser asks a server function for a SEP-10 challenge, the Owner's Stellar wallet signs it, and a second server function checks it with core's sign-in service. The answer is a one-hour HS256 JWT in an `HttpOnly`, `SameSite=Lax` cookie. Every page and server function under `_dashboard` reads that cookie, and a missing or lapsed session goes to `/sign-in?redirect=…`. Because the server can read the session, the dashboard renders on the server.

The Owner proves control of its account's master key. Core checks the signature against the G… address in the challenge and doesn't read the account from the network, so signing in works for an account that isn't funded yet. The challenge's web auth domain and the session's issuer come from `WEB_AUTH_DOMAIN`, never from the request.

## Considered Options

- **The Facilitator signs Owners in, and the website sends a bearer token from `sessionStorage`:** we did this, and dropped it. The website was a second origin that needed CORS, and every Owner page waited for the browser to call the Facilitator. ADR 0012 keeps apps from calling each other.
- **`WebAuth` from `@stellar/stellar-sdk`:** rejected. Core builds and checks the challenge with `@stellar/stellar-base`, because the full SDK made the workerd test pool fail with "Message is too large" on CI's 2 CPUs.
- **Checking the account's signers and thresholds on Horizon:** rejected for now. It needs a network call, and it fails for an account that isn't funded.

## Consequences

- The app's secrets are `SEP10_SIGNING_KEY` and `SESSION_SECRET`. The Facilitator has neither.
- The master key signs in even after the Owner sets its weight to 0. An Owner that rotates away a leaked master key must also revoke its API keys.
- A stolen session can issue and revoke API keys for one hour. It can't move money, which needs the Owner's signature on a Withdrawal.
- Server functions answer `{ ok, value }` or `{ ok: false, message }` and never send a stack or a cause to the browser.
