# The app serves SEP-10 over HTTP beside its cookie session

The app serves the `stellar.toml` file of SEP-1 at `https://<WEB_AUTH_DOMAIN>/.well-known/stellar.toml`. A wallet that reads it finds `NETWORK_PASSPHRASE`, `WEB_AUTH_ENDPOINT` and `SIGNING_KEY`. The endpoint is `/auth` on the same host, and it follows SEP-10:

- `GET /auth?account=G…` answers `{ transaction, network_passphrase }`.
- `POST /auth` takes the signed transaction as JSON or as a form, and answers `{ token }`.
- A refusal is a 400 with `{ error }`. A `memo` or `client_domain` parameter is refused, and so is a `home_domain` that isn't `HOME_DOMAIN`.
- Every answer allows any origin, as SEP-1 and SEP-10 ask.
- No cache keeps a challenge or a token.

Core makes the file (`stellarToml` of the sign-in service) and the challenge. The app turns the service's answers into HTTP in [`src/server/web-auth.ts`](../../apps/app/src/server/web-auth.ts). Two server routes call that code: `src/routes/[.]well-known/stellar[.]toml.ts` and `src/routes/auth.ts`. The routes use `webAuth()` in `src/server/ray.ts`, not `ray()`, so a bad Relayer secret doesn't stop a wallet from signing in.

`WEB_AUTH_ENDPOINT` comes from `WEB_AUTH_DOMAIN`, with no new setting: `https://testnet-app.useray.xyz/auth` on testnet, and `http://localhost:5173/auth` in `vp run dev`. Only `localhost` uses `http`, so that sign-in works locally without TLS. The token is the same one-hour HS256 JWT that the session cookie holds (ADR 0013), and its `iss` is the endpoint. The endpoint sets no cookie, and nothing in the app reads the token yet.

## Considered Options

- **Only the TOML file:** rejected. A file that names an endpoint that doesn't exist makes every wallet that reads it fail.
- **The token replaces the cookie:** rejected. ADR 0013 chose the cookie so the dashboard renders on the server, and a bearer token would need the CORS and the `sessionStorage` that ADR 0013 dropped.
- **A `WEB_AUTH_ENDPOINT` setting for each Environment:** rejected. It can only repeat `WEB_AUTH_DOMAIN`, and the two could disagree. SEP-10 needs the challenge's `web_auth_domain` to be the host of the endpoint.

## Consequences

- A wallet can sign in to Ray with SEP-10 and hold a token. To let that token open the dashboard or call an API, a later decision must say what reads it.
- The token is as strong as the session. A stolen token can issue and revoke API keys for one hour. It can't move money (ADR 0013).
- Core still signs for the Stellar test network only. A mainnet Environment must change `NETWORK_PASSPHRASE` in core, and then the file follows.
- The sign-in checks of core apply to the new endpoint as they do to the cookie flow. Only the account's master key signs in, an `M…` address is refused, and a challenge can be exchanged for a token more than once in its 5 minutes. A wallet that needs any of these needs a change in core.
- `vp -C apps/app test` runs a SEP-10 client from `@stellar/stellar-sdk` (`WebAuth.readChallengeTx`) against the app's functions, as a wallet would. After each deploy, run the SEP-1 and SEP-10 checks of the Stellar anchor validator (`@stellar/anchor-tests`) against the Environment's host. They must pass.
