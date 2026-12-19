# The Owner Durable Object takes its tables from drizzle and migrates before its first write

`@rayprotocol/db` describes the `Owner` Durable Object's tables (`api_keys` and `unified_wallets`) with drizzle, and `drizzle-kit generate` writes their migrations for the `durable-sqlite` driver. The Facilitator's `Owner` queries the tables with drizzle and runs the migrations with drizzle's migrator.

The migrations run before each write: `addApiKey` and `createUnifiedWallet`. A read first checks for drizzle's `__drizzle_migrations` table. If it is missing, the Owner has never written anything, so the read answers "nothing" and writes nothing. If it is there, the read runs any new migrations first, so a read never sees an old schema.

## Considered Options

- **Migrate in the constructor, inside `blockConcurrencyWhile`:** rejected. Every Durable Object would then create its tables when it starts, also for an Owner that is only in a made-up API key. ADR 0009 counts on `hasApiKey` writing nothing for such an Owner.
- **Keep the SQL inline in the Durable Object:** rejected. Each method had its own `CREATE TABLE IF NOT EXISTS`, and a new column needed a hand-written change for the Owners that already exist.

## Consequences

- The limit of 3 Unified Wallets is in `@rayprotocol/core` (`UNIFIED_WALLETS_PER_OWNER`), so the schema's `CHECK` and the Facilitator use the same number.
- A local Durable Object that the inline SQL created has the tables but no `__drizzle_migrations`. Delete `apps/facilitator/.cloudflare/state` once.
- `apps/facilitator/test/facilitator.test.ts` checks that a made-up Owner's Durable Object has no tables.
