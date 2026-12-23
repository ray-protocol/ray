import { Account, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-base";
import { describe, expect, it } from "vite-plus/test";
import { createSignInService, isSignInChallenge } from "../sign-in.ts";
import type { Challenge } from "../sign-in.ts";

const TESTNET = "Test SDF Network ; September 2015";
const CONTRACT_ADDRESS = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const START = Date.UTC(2026, 11, 19);

const SIGNING_PUBLIC_KEY = "GD6OZJZYLTRXHBF5LNOCGAKPFENCA7PNMRVDKLF3CBRD4YHRPTGPL5I4";

const signInAt = (clock: Readonly<{ ms: number }>, webAuthDomain = "app.test") =>
  createSignInService({
    signingKey: "SABN2KTBBGHM7WTSAJE766YVO43V3IYDK64OWYH4NB2LESX67HWCVISW",
    sessionSecret: "test-session-secret-of-at-least-32-bytes",
    homeDomain: "localhost",
    webAuthDomain,
    now: () => clock.ms,
    randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
  });

function signed({ transaction, networkPassphrase }: Challenge, ...signers: ReadonlyArray<Keypair>) {
  const parsed = TransactionBuilder.fromXDR(transaction, networkPassphrase);
  signers.forEach((signer) => parsed.sign(signer));
  return parsed.toXDR();
}

describe("the SEP-10 challenge", () => {
  it("is a testnet transaction that Ray signed for the account", () => {
    const owner = Keypair.random();

    const challenge = signInAt({ ms: START }).challenge(owner.publicKey()).unwrap();

    expect(challenge.networkPassphrase).toBe(TESTNET);
    const transaction = TransactionBuilder.fromXDR(challenge.transaction, TESTNET);
    expect(transaction.signatures).toHaveLength(1);
    expect("operations" in transaction && transaction.operations[0]?.source).toBe(
      owner.publicKey(),
    );
    expect(isSignInChallenge(challenge.transaction, owner.publicKey(), TESTNET)).toBe(true);
  });

  it.for([
    ["a contract address", CONTRACT_ADDRESS],
    ["a missing account", ""],
    ["a mistyped G… address", "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PQ"],
  ] as const)("isn't made for %s", ([, account]) => {
    const challenge = signInAt({ ms: START }).challenge(account);

    expect(challenge.isErr() && challenge.error._tag).toBe("NotAnOwnerError");
  });

  it("isn't taken for another account by the wallet check", () => {
    const challenge = signInAt({ ms: START }).challenge(Keypair.random().publicKey()).unwrap();

    expect(isSignInChallenge(challenge.transaction, Keypair.random().publicKey(), TESTNET)).toBe(
      false,
    );
  });
});

describe("signing in", () => {
  it("gives a session for the G… address that signed the challenge", async () => {
    const owner = Keypair.random();
    const service = signInAt({ ms: START });

    const session = (
      await service.signIn(signed(service.challenge(owner.publicKey()).unwrap(), owner))
    ).unwrap();

    expect(session.owner).toBe(owner.publicKey());
    expect(await service.ownerOfSession(session.token)).toBe(owner.publicKey());
  });

  it.for([
    ["isn't signed by the account", (_owner: Keypair) => []],
    ["is signed by another key", (_owner: Keypair) => [Keypair.random()]],
  ] as const)("refuses a challenge that %s", async ([, signersFor]) => {
    const owner = Keypair.random();
    const service = signInAt({ ms: START });

    const session = await service.signIn(
      signed(service.challenge(owner.publicKey()).unwrap(), ...signersFor(owner)),
    );

    expect(session.isErr() && session.error._tag).toBe("ChallengeRejectedError");
  });

  it("refuses a challenge that a key other than Ray's made", async () => {
    const owner = Keypair.random();
    const impostor = Keypair.random();
    const now = Math.floor(START / 1000);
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
          value: "app.test",
          source: impostor.publicKey(),
        }),
      )
      .build();
    forged.sign(impostor, owner);

    const session = await signInAt({ ms: START }).signIn(forged.toXDR());

    expect(session.isErr() && session.error._tag).toBe("ChallengeRejectedError");
  });

  it("refuses a challenge signed after it lapsed", async () => {
    const owner = Keypair.random();
    const clock = { ms: START };
    const service = signInAt(clock);
    const challenge = service.challenge(owner.publicKey()).unwrap();
    clock.ms += 6 * 60 * 1000;

    const session = await service.signIn(signed(challenge, owner));

    expect(session.isErr() && session.error._tag).toBe("ChallengeRejectedError");
  });

  it.for([["not a transaction"], [undefined], [42]])(
    "refuses %j as a challenge",
    async ([body]) => {
      const session = await signInAt({ ms: START }).signIn(body);

      expect(session.isErr() && session.error._tag).toBe("MalformedChallengeError");
    },
  );
});

describe("the session", () => {
  it("ends after one hour", async () => {
    const owner = Keypair.random();
    const clock = { ms: START };
    const service = signInAt(clock);
    const { token } = (
      await service.signIn(signed(service.challenge(owner.publicKey()).unwrap(), owner))
    ).unwrap();
    clock.ms += 61 * 60 * 1000;

    expect(await service.ownerOfSession(token)).toBeUndefined();
  });

  it.for([
    ["no token", undefined],
    ["a made-up token", "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJHIn0.c2lnbmF0dXJl"],
    [
      "an API key",
      `ray_sk_GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP_${"a".repeat(52)}`,
    ],
  ] as const)("names no Owner for %s", async ([, token]) => {
    expect(await signInAt({ ms: START }).ownerOfSession(token)).toBeUndefined();
  });
});

describe("the stellar.toml", () => {
  it("names the network, Ray's SEP-10 endpoint on its web auth domain and the public signing key", () => {
    const toml = signInAt({ ms: START }, "testnet-app.useray.xyz").stellarToml();

    expect(toml).toBe(
      [
        'NETWORK_PASSPHRASE = "Test SDF Network ; September 2015"',
        'WEB_AUTH_ENDPOINT = "https://testnet-app.useray.xyz/auth"',
        `SIGNING_KEY = "${SIGNING_PUBLIC_KEY}"`,
        "",
      ].join("\n"),
    );
  });

  it("points a local app at http, because SEP-1 allows it only for localhost", () => {
    const toml = signInAt({ ms: START }, "localhost:5173").stellarToml();

    expect(toml).toContain('WEB_AUTH_ENDPOINT = "http://localhost:5173/auth"');
  });

  it("never holds the secret key", () => {
    expect(signInAt({ ms: START }).stellarToml()).not.toContain("SABN2KTB");
  });
});
