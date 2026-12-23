import { createSignInService } from "@rayprotocol/core/sign-in";
import { Keypair, TransactionBuilder, WebAuth } from "@stellar/stellar-sdk";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import {
  stellarTomlResponse,
  webAuthChallengeResponse,
  webAuthPreflightResponse,
  webAuthTokenResponse,
} from "../src/server/web-auth.ts";

const SIGNING_PUBLIC_KEY = "GD6OZJZYLTRXHBF5LNOCGAKPFENCA7PNMRVDKLF3CBRD4YHRPTGPL5I4";
const TESTNET = "Test SDF Network ; September 2015";
const CONTRACT_ADDRESS = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

const deps = {
  signIn: createSignInService({
    signingKey: env.SEP10_SIGNING_KEY,
    sessionSecret: env.SESSION_SECRET,
    homeDomain: env.HOME_DOMAIN,
    webAuthDomain: env.WEB_AUTH_DOMAIN,
    now: () => Date.now(),
    randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
  }),
  homeDomain: env.HOME_DOMAIN,
};

const tomlValue = (toml: string, key: string): string | undefined =>
  toml
    .split("\n")
    .map((line) => line.match(/^([A-Z_]+) = "(.*)"$/))
    .find((match) => match?.[1] === key)?.[2];

const challengeRequest = (query: string) => new Request(`http://localhost:5173/auth${query}`);

const postRequest = (body: string, contentType: string) =>
  new Request("http://localhost:5173/auth", {
    method: "POST",
    headers: { "Content-Type": contentType },
    body,
  });

const postJson = (body: unknown) => postRequest(JSON.stringify(body), "application/json");

const challengeFor = async (owner: Keypair) => {
  const answer = webAuthChallengeResponse(deps, challengeRequest(`?account=${owner.publicKey()}`));
  return answer.json<{ transaction: string; network_passphrase: string }>();
};

const signedBy = (transaction: string, owner: Keypair): string => {
  const parsed = TransactionBuilder.fromXDR(transaction, TESTNET);
  parsed.sign(owner);
  return parsed.toXDR();
};

describe("the stellar.toml", () => {
  it("is plain text that any origin may read", async () => {
    const answer = stellarTomlResponse(deps);

    expect(answer.status).toBe(200);
    expect(answer.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(answer.headers.get("Access-Control-Allow-Origin")).toBe("*");
  });

  it("holds the endpoint and the public key that a wallet needs", async () => {
    const toml = await stellarTomlResponse(deps).text();

    expect(tomlValue(toml, "WEB_AUTH_ENDPOINT")).toBe("http://localhost:5173/auth");
    expect(tomlValue(toml, "SIGNING_KEY")).toBe(SIGNING_PUBLIC_KEY);
    expect(toml).not.toContain(env.SEP10_SIGNING_KEY);
  });
});

describe("a wallet that reads the stellar.toml", () => {
  it("gets a challenge that it accepts, signs it and gets a token for its account", async () => {
    const toml = await stellarTomlResponse(deps).text();
    const owner = Keypair.random();

    const challenge = await challengeFor(owner);
    const readable = WebAuth.readChallengeTx(
      challenge.transaction,
      tomlValue(toml, "SIGNING_KEY") ?? "",
      challenge.network_passphrase,
      env.HOME_DOMAIN,
      new URL(tomlValue(toml, "WEB_AUTH_ENDPOINT") ?? "").host,
    );
    const answer = await webAuthTokenResponse(
      deps,
      postJson({ transaction: signedBy(challenge.transaction, owner) }),
    );
    const { token } = await answer.json<{ token: string }>();

    expect(challenge.network_passphrase).toBe(TESTNET);
    expect(readable.clientAccountID).toBe(owner.publicKey());
    expect(answer.status).toBe(200);
    expect(await deps.signIn.ownerOfSession(token)).toBe(owner.publicKey());
  });

  it("gets a token with the claims that SEP-10 asks for, and no cookie", async () => {
    const owner = Keypair.random();
    const challenge = await challengeFor(owner);

    const answer = await webAuthTokenResponse(
      deps,
      postJson({ transaction: signedBy(challenge.transaction, owner) }),
    );
    const { token } = await answer.json<{ token: string }>();
    const claims: { sub: string; iss: string; iat: number; exp: number } = JSON.parse(
      atob(token.split(".")[1] ?? ""),
    );

    expect(claims).toMatchObject({ sub: owner.publicKey(), iss: "http://localhost:5173/auth" });
    expect(claims.exp - claims.iat).toBe(60 * 60);
    expect(answer.headers.get("Set-Cookie")).toBeNull();
  });

  it("can send the signed challenge as a form", async () => {
    const owner = Keypair.random();
    const challenge = await challengeFor(owner);
    const form = new URLSearchParams({ transaction: signedBy(challenge.transaction, owner) });

    const answer = await webAuthTokenResponse(
      deps,
      postRequest(form.toString(), "application/x-www-form-urlencoded"),
    );

    expect(answer.status).toBe(200);
    expect((await answer.json<{ token: string }>()).token).toEqual(expect.any(String));
  });

  it("reads a content type in any case", async () => {
    const owner = Keypair.random();
    const challenge = await challengeFor(owner);

    const answer = await webAuthTokenResponse(
      deps,
      postRequest(
        JSON.stringify({ transaction: signedBy(challenge.transaction, owner) }),
        "Application/JSON; charset=UTF-8",
      ),
    );

    expect(answer.status).toBe(200);
  });

  it("is never served a challenge or a token from a cache, and any origin may ask", async () => {
    const owner = Keypair.random();

    const challenge = webAuthChallengeResponse(
      deps,
      challengeRequest(`?account=${owner.publicKey()}`),
    );
    const token = await webAuthTokenResponse(deps, postJson({ transaction: "nope" }));

    expect(challenge.headers.get("Cache-Control")).toBe("no-store");
    expect(challenge.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(token.headers.get("Cache-Control")).toBe("no-store");
    expect(token.headers.get("Access-Control-Allow-Origin")).toBe("*");
  });

  it("answers a browser's preflight", () => {
    const answer = webAuthPreflightResponse();

    expect(answer.status).toBe(204);
    expect(answer.headers.get("Access-Control-Allow-Origin")).toBe("*");
    expect(answer.headers.get("Access-Control-Allow-Methods")).toBe("GET, POST, OPTIONS");
    expect(answer.headers.get("Access-Control-Allow-Headers")).toBe("Content-Type");
  });
});

describe("a challenge request that Ray refuses", () => {
  it.for([
    ["has no account", ""],
    ["names a contract address", `?account=${CONTRACT_ADDRESS}`],
    ["names another home domain", `?account=${Keypair.random().publicKey()}&home_domain=evil.test`],
    ["asks for a memo", `?account=${Keypair.random().publicKey()}&memo=1`],
    [
      "asks for a client domain",
      `?account=${Keypair.random().publicKey()}&client_domain=wallet.test`,
    ],
  ] as const)("%s", async ([, query]) => {
    const answer = webAuthChallengeResponse(deps, challengeRequest(query));
    const body = await answer.json<{ error: string }>();

    expect(answer.status).toBe(400);
    expect(body.error).toEqual(expect.any(String));
    expect(answer.headers.get("Access-Control-Allow-Origin")).toBe("*");
  });

  it("serves a request that names Ray's own home domain", async () => {
    const owner = Keypair.random();

    const answer = webAuthChallengeResponse(
      deps,
      challengeRequest(`?account=${owner.publicKey()}&home_domain=${env.HOME_DOMAIN}`),
    );

    expect(answer.status).toBe(200);
  });
});

describe("a token request that Ray refuses", () => {
  it.for([
    ["a body that isn't JSON", postRequest("{", "application/json")],
    ["a body with no transaction", postJson({})],
    ["a transaction that isn't one", postJson({ transaction: "nope" })],
    ["a transaction that is a number", postJson({ transaction: 42 })],
    ["a content type that Ray doesn't read", postRequest("x", "text/plain")],
  ] as const)("answers 400 for %s", async ([, request]) => {
    const answer = await webAuthTokenResponse(deps, request);

    expect(answer.status).toBe(400);
    expect(await answer.json()).toEqual({ error: expect.any(String) });
  });

  it("answers 400 for a challenge that its account didn't sign, and gives no token", async () => {
    const owner = Keypair.random();
    const challenge = await challengeFor(owner);

    const answer = await webAuthTokenResponse(
      deps,
      postJson({ transaction: challenge.transaction }),
    );
    const body = await answer.json();

    expect(answer.status).toBe(400);
    expect(body).toEqual({
      error: "The challenge isn't Ray's, has lapsed or isn't signed by the Owner",
    });
  });
});
