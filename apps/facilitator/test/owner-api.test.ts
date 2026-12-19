import { receivingAddress, walletId } from "@rayprotocol/core/wallets";
import { Account, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-base";
import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import { createApp } from "../src/app.ts";
import { rayFacilitator } from "../src/evm.ts";

const TESTNET = "Test SDF Network ; September 2015";
const CONTRACT_ADDRESS = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

const url = (path: string) => `https://facilitator.test${path}`;

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

type Challenge = { readonly transaction: string; readonly network_passphrase: string };

async function challengeFor(account: string): Promise<Challenge> {
  const response = await exports.default.fetch(url(`/auth?account=${account}`));
  expect(response.status).toBe(200);
  return response.json<Challenge>();
}

function signed(challenge: Challenge, ...signers: ReadonlyArray<Keypair>): string {
  const transaction = TransactionBuilder.fromXDR(
    challenge.transaction,
    challenge.network_passphrase,
  );
  signers.forEach((signer) => transaction.sign(signer));
  return transaction.toXDR();
}

function exchange(transaction: string) {
  return exports.default.fetch(url("/auth"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ transaction }),
  });
}

async function signIn(owner: Keypair): Promise<string> {
  const response = await exchange(signed(await challengeFor(owner.publicKey()), owner));
  expect(response.status).toBe(200);
  const { token } = await response.json<{ token: string }>();
  return token;
}

function ownerRequest(
  token: string,
  method: "GET" | "POST" | "DELETE",
  path: string,
): Promise<Response> {
  return exports.default.fetch(url(path), { method, headers: bearer(token) });
}

type CreatedApiKey = { readonly id: string; readonly apiKey: string; readonly hint: string };

async function createApiKey(token: string): Promise<CreatedApiKey> {
  const response = await ownerRequest(token, "POST", "/owner/api-keys");
  expect(response.status).toBe(201);
  return response.json<CreatedApiKey>();
}

describe("SEP-10 sign-in", () => {
  it("gives a testnet challenge signed by Ray for the account", async () => {
    const owner = Keypair.random();

    const challenge = await challengeFor(owner.publicKey());

    expect(challenge.network_passphrase).toBe(TESTNET);
    const transaction = TransactionBuilder.fromXDR(challenge.transaction, TESTNET);
    expect(transaction.signatures).toHaveLength(1);
    expect("operations" in transaction && transaction.operations[0]?.source).toBe(
      owner.publicKey(),
    );
  });

  it.for([
    ["a contract address", CONTRACT_ADDRESS],
    ["a missing account", ""],
    ["a mistyped G… address", "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PQ"],
  ])("answers 400 to a challenge for %s", async ([, account]) => {
    const response = await exports.default.fetch(url(`/auth?account=${account}`));

    expect(response.status).toBe(400);
  });

  it("gives a session for the G… address that signed the challenge", async () => {
    const owner = Keypair.random();

    const token = await signIn(owner);

    const response = await ownerRequest(token, "GET", "/owner");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ owner: owner.publicKey() });
  });

  it.for([
    ["isn't signed by the account", (_owner: Keypair) => []],
    ["is signed by another key", (_owner: Keypair) => [Keypair.random()]],
  ] as const)("answers 401 to a challenge that %s", async ([, signersFor]) => {
    const owner = Keypair.random();
    const challenge = await challengeFor(owner.publicKey());

    const response = await exchange(signed(challenge, ...signersFor(owner)));

    expect(response.status).toBe(401);
  });

  it("answers 401 to a challenge that a key other than Ray's made", async () => {
    const owner = Keypair.random();
    const impostor = Keypair.random();
    const now = Math.floor(Date.now() / 1000);
    const forged = new TransactionBuilder(new Account(impostor.publicKey(), "-1"), {
      fee: "100",
      networkPassphrase: TESTNET,
      timebounds: { minTime: now, maxTime: now + 300 },
    })
      .addOperation(
        Operation.manageData({
          name: "localhost auth",
          value: "a".repeat(64),
          source: owner.publicKey(),
        }),
      )
      .addOperation(
        Operation.manageData({
          name: "web_auth_domain",
          value: "facilitator.test",
          source: impostor.publicKey(),
        }),
      )
      .build();
    forged.sign(impostor, owner);

    const response = await exchange(forged.toXDR());

    expect(response.status).toBe(401);
  });

  it("answers 401 to a challenge signed after it lapsed", async () => {
    const owner = Keypair.random();
    const clock = { ms: Date.now() };
    const app = createApp({ facilitatorFor: rayFacilitator, now: () => clock.ms });
    const issued = await app.request(`/auth?account=${owner.publicKey()}`, {}, env);
    const challenge = await issued.json<Challenge>();
    clock.ms += 6 * 60 * 1000;

    const response = await app.request(
      "/auth",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transaction: signed(challenge, owner) }),
      },
      env,
    );

    expect(response.status).toBe(401);
  });

  it("answers 400 to a body that isn't a transaction", async () => {
    const response = await exchange("not a transaction");

    expect(response.status).toBe(400);
  });

  it.for([
    ["/owner", "no session", undefined],
    ["/owner/wallets", "no session", undefined],
    ["/owner/api-keys", "a made-up session", "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJHIn0.c2lnbmF0dXJl"],
  ] as const)("answers 401 to %s with %s", async ([path, , token]) => {
    const response = await exports.default.fetch(url(path), {
      headers: token === undefined ? {} : bearer(token),
    });

    expect(response.status).toBe(401);
  });

  it("doesn't take an API key as a session", async () => {
    const token = await signIn(Keypair.random());
    const { apiKey } = await createApiKey(token);

    const response = await ownerRequest(apiKey, "GET", "/owner/wallets");

    expect(response.status).toBe(401);
  });
});

describe("Unified Wallets", () => {
  it("has none before the Owner creates one", async () => {
    const token = await signIn(Keypair.random());

    const response = await ownerRequest(token, "GET", "/owner/wallets");

    expect(await response.json()).toEqual({ wallets: [], limit: 3 });
  });

  it("numbers them 0, 1 and 2 with the SDK's Wallet ID and Receiving address", async () => {
    const owner = Keypair.random();
    const token = await signIn(owner);
    const expected = [0, 1, 2].map((index) => {
      const id = walletId(owner.publicKey(), index);
      return { index, walletId: id, receivingAddress: receivingAddress(id) };
    });

    const created = await Promise.all(
      [0, 1, 2].map(async () => {
        const response = await ownerRequest(token, "POST", "/owner/wallets");
        expect(response.status).toBe(201);
        return response.json<{ index: number }>();
      }),
    );

    expect(created.toSorted((a, b) => a.index - b.index)).toEqual(expected);
    const listed = await ownerRequest(token, "GET", "/owner/wallets");
    expect(await listed.json()).toEqual({ wallets: expected, limit: 3 });
  });

  it("refuses a fourth", async () => {
    const token = await signIn(Keypair.random());
    for (const _ of [0, 1, 2]) {
      await ownerRequest(token, "POST", "/owner/wallets");
    }

    const response = await ownerRequest(token, "POST", "/owner/wallets");

    expect(response.status).toBe(409);
    const listed = await ownerRequest(token, "GET", "/owner/wallets");
    expect((await listed.json<{ wallets: ReadonlyArray<unknown> }>()).wallets).toHaveLength(3);
  });

  it("keeps each Owner's Unified Wallets apart", async () => {
    const first = await signIn(Keypair.random());
    const second = await signIn(Keypair.random());
    await ownerRequest(first, "POST", "/owner/wallets");

    const response = await ownerRequest(second, "GET", "/owner/wallets");

    expect(await response.json()).toMatchObject({ wallets: [] });
  });
});

describe("API keys", () => {
  it("shows a new key once, and lists it only by its hint", async () => {
    const owner = Keypair.random();
    const token = await signIn(owner);

    const created = await createApiKey(token);

    expect(created.apiKey).toMatch(new RegExp(`^ray_sk_${owner.publicKey()}_[a-z2-7]{52}$`));
    expect(created.hint).toBe(created.apiKey.slice(-4));
    const response = await ownerRequest(token, "GET", "/owner/api-keys");
    const listed = await response.text();
    expect(listed).not.toContain(created.apiKey);
    expect(JSON.parse(listed)).toEqual({
      apiKeys: [{ id: created.id, hint: created.hint, createdAt: expect.any(Number) }],
      limit: 10,
    });
  });

  it("issues a key that the Facilitator takes", async () => {
    const { apiKey } = await createApiKey(await signIn(Keypair.random()));

    const response = await exports.default.fetch(url("/supported"), { headers: bearer(apiKey) });

    expect(response.status).toBe(200);
  });

  it("answers 401 on the Facilitator once the key is revoked", async () => {
    const token = await signIn(Keypair.random());
    const { id, apiKey } = await createApiKey(token);
    const kept = await createApiKey(token);

    const revoked = await ownerRequest(token, "DELETE", `/owner/api-keys/${id}`);

    expect(revoked.status).toBe(204);
    const response = await exports.default.fetch(url("/supported"), { headers: bearer(apiKey) });
    expect(response.status).toBe(401);
    const keptResponse = await exports.default.fetch(url("/supported"), {
      headers: bearer(kept.apiKey),
    });
    expect(keptResponse.status).toBe(200);
    const listed = await ownerRequest(token, "GET", "/owner/api-keys");
    expect(await listed.json()).toMatchObject({ apiKeys: [{ id: kept.id }] });
  });

  it("refuses an eleventh key until the Owner revokes one", async () => {
    const token = await signIn(Keypair.random());
    const keys = await Promise.all(Array.from({ length: 10 }, () => createApiKey(token)));

    const refused = await ownerRequest(token, "POST", "/owner/api-keys");

    expect(refused.status).toBe(409);
    await ownerRequest(token, "DELETE", `/owner/api-keys/${keys[0]?.id ?? ""}`);
    const accepted = await ownerRequest(token, "POST", "/owner/api-keys");
    expect(accepted.status).toBe(201);
  });

  it("answers 404 to revoking another Owner's key", async () => {
    const { id, apiKey } = await createApiKey(await signIn(Keypair.random()));

    const response = await ownerRequest(
      await signIn(Keypair.random()),
      "DELETE",
      `/owner/api-keys/${id}`,
    );

    expect(response.status).toBe(404);
    const supported = await exports.default.fetch(url("/supported"), {
      headers: bearer(apiKey),
    });
    expect(supported.status).toBe(200);
  });
});

describe("the website's origin", () => {
  it("may call the Owner routes from the browser", async () => {
    const response = await exports.default.fetch(url("/owner/wallets"), {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:5173",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization",
      },
    });

    expect(response.headers.get("Access-Control-Allow-Origin")).toBe("http://localhost:5173");
  });

  it("is the only origin that may", async () => {
    const response = await exports.default.fetch(url("/auth?account=G"), {
      headers: { Origin: "https://elsewhere.example" },
    });

    expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });
});
