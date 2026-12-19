import { createOwnerService } from "@rayprotocol/core/owners";
import { createSignInService } from "@rayprotocol/core/sign-in";
import { createServerOnlyFn } from "@tanstack/react-start";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";

const randomBytes = (length: number) => crypto.getRandomValues(new Uint8Array(length));

export const ray = createServerOnlyFn(() => ({
  owners: createOwnerService({
    db: drizzle(env.DB),
    now: () => Date.now(),
    randomBytes,
    newId: () => crypto.randomUUID(),
  }),
  signIn: createSignInService({
    signingKey: env.SEP10_SIGNING_KEY,
    sessionSecret: env.SESSION_SECRET,
    homeDomain: env.HOME_DOMAIN,
    webAuthDomain: env.WEB_AUTH_DOMAIN,
    now: () => Date.now(),
    randomBytes,
  }),
}));
