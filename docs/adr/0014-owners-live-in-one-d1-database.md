# API keys and Unified Wallets live in one D1 database that the app and the Facilitator share

The app and the Facilitator both bind one D1 database: `ray-testnet` on testnet, and `ray-local` on a computer (ADR 0020). The app writes an Owner's Unified Wallets and API keys through core's Owner service, and the Facilitator reads the API keys through the same service to accept `/verify` and `/settle`. `@rayprotocol/db` describes the tables with drizzle, and the migrations go into D1 with `cf d1 migrations apply`.

An API key is `ray_sk_<Owner>_<secret>`, with a 32-byte random secret in lowercase base32. The table holds only its SHA-256. A lookup needs the hash and the Owner named in the key to match. An Owner has at most 3 Unified Wallets and 10 API keys. Each limit is checked in the same SQL statement as the insert, so two requests at the same time can't pass it.

## Considered Options

- **One SQLite Durable Object per Owner, inside the Facilitator:** we did this, and dropped it. Only the Facilitator could reach the Durable Object, so the app had to call the Facilitator over HTTP for every page (ADR 0012). A cross-script Durable Object binding pulled the Facilitator's source into the app's type check.
- **The app calls the Facilitator through a service binding:** rejected. It is still one app calling another, and the Facilitator would keep routes that only the app uses.

## Consequences

- A made-up API key reads one index and writes nothing.
- In local development, both Workers use `.cloudflare/state` at the repository root and the same D1 ID (`LOCAL_DATABASE_ID` in `@rayprotocol/db/migrations`), and `vp run db:migrate:local` brings that database up to date. Data from the old Durable Object isn't moved.
