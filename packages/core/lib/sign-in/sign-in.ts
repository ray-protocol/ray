import {
  Account,
  Keypair,
  Networks,
  Operation,
  StrKey,
  TransactionBuilder,
} from "@stellar/stellar-base";
import type { xdr, Transaction } from "@stellar/stellar-base";
import { Result, TaggedError } from "better-result";
import { SignJWT, jwtVerify } from "jose";

const CHALLENGE_SECONDS = 5 * 60;
const CLOCK_GRACE_SECONDS = 5 * 60;
const CHALLENGE_NONCE_BYTES = 48;
const NONCE_LENGTH = 64;
const WEB_AUTH_DOMAIN_KEY = "web_auth_domain";
export const SESSION_SECONDS = 60 * 60;
const SESSION_ALGORITHM = "HS256";

const NETWORK_PASSPHRASE = Networks.TESTNET;

export type SignInConfig = {
  readonly signingKey: string;
  readonly sessionSecret: string;
  readonly homeDomain: string;
  readonly webAuthDomain: string;
};

export type SignInDeps = SignInConfig & {
  readonly now: () => number;
  readonly randomBytes: (length: number) => Uint8Array;
};

export type Challenge = { readonly transaction: string; readonly networkPassphrase: string };

export type Session = { readonly owner: string; readonly token: string };

export class NotAnOwnerError extends TaggedError("NotAnOwnerError")<{
  account: string;
  message: string;
}> {}

export class MalformedChallengeError extends TaggedError("MalformedChallengeError")<{
  message: string;
}> {}

export class ChallengeRejectedError extends TaggedError("ChallengeRejectedError")<{
  message: string;
  cause: unknown;
}> {}

const CHALLENGE_REJECTED = "The challenge isn't Ray's, has lapsed or isn't signed by the Owner";

export type SignInError = MalformedChallengeError | ChallengeRejectedError;

type ChallengeRequest = {
  readonly account: string;
  readonly nonce: Uint8Array;
  readonly nowMs: number;
};

function challengeFor(
  config: Readonly<SignInConfig>,
  { account, nonce, nowMs }: Readonly<ChallengeRequest>,
): Result<string, NotAnOwnerError> {
  if (!StrKey.isValidEd25519PublicKey(account)) {
    return Result.err(
      new NotAnOwnerError({
        account,
        message: `The Owner must be a G… Stellar address, got "${account}"`,
      }),
    );
  }
  const server = Keypair.fromSecret(config.signingKey);
  const now = Math.floor(nowMs / 1000);
  const transaction = new TransactionBuilder(new Account(server.publicKey(), "-1"), {
    fee: "100",
    networkPassphrase: NETWORK_PASSPHRASE,
    timebounds: { minTime: now, maxTime: now + CHALLENGE_SECONDS },
  })
    .addOperation(
      Operation.manageData({
        name: `${config.homeDomain} auth`,
        value: Buffer.from(nonce).toString("base64"),
        source: account,
      }),
    )
    .addOperation(
      Operation.manageData({
        name: WEB_AUTH_DOMAIN_KEY,
        value: config.webAuthDomain,
        source: server.publicKey(),
      }),
    )
    .build();
  transaction.sign(server);
  return Result.ok(transaction.toXDR());
}

type ManageData = { readonly name: string; readonly value: string; readonly source: string };

function manageDataOf(operation: Transaction["operations"][number]): ManageData | undefined {
  return operation.type === "manageData" && operation.source !== undefined
    ? { name: operation.name, value: operation.value?.toString() ?? "", source: operation.source }
    : undefined;
}

function isSignedBy(transaction: Transaction, account: string): boolean {
  const keypair = Keypair.fromPublicKey(account);
  const hint = keypair.signatureHint();
  const hash = transaction.hash();
  return transaction.signatures.some(
    (signature: Readonly<xdr.DecoratedSignature>) =>
      Buffer.from(signature.hint()).equals(Buffer.from(hint)) &&
      keypair.verify(hash, signature.signature()),
  );
}

function challengeProblem(
  config: Readonly<SignInConfig>,
  transaction: Transaction,
  nowMs: number,
): string | undefined {
  const server = Keypair.fromSecret(config.signingKey).publicKey();
  const now = Math.floor(nowMs / 1000);
  const operations = transaction.operations.map(manageDataOf);
  const [first, ...rest] = operations;
  const { minTime, maxTime } = transaction.timeBounds ?? { minTime: "0", maxTime: "0" };
  if (transaction.source !== server || transaction.sequence !== "0") {
    return "it isn't a Ray challenge";
  }
  if (
    Number(maxTime) === 0 ||
    now < Number(minTime) - CLOCK_GRACE_SECONDS ||
    now > Number(maxTime)
  ) {
    return "it has lapsed";
  }
  if (
    first === undefined ||
    first.name !== `${config.homeDomain} auth` ||
    first.value.length !== NONCE_LENGTH ||
    !StrKey.isValidEd25519PublicKey(first.source)
  ) {
    return "its first operation isn't a SEP-10 auth entry for an Owner";
  }
  if (rest.some((operation) => operation === undefined || operation.source !== server)) {
    return "it has an operation that isn't Ray's";
  }
  if (
    !rest.some(
      (operation) =>
        operation?.name === WEB_AUTH_DOMAIN_KEY && operation.value === config.webAuthDomain,
    )
  ) {
    return "its web auth domain isn't Ray's";
  }
  if (transaction.signatures.length !== 2 || !isSignedBy(transaction, server)) {
    return "it isn't signed by Ray and the Owner alone";
  }
  if (!isSignedBy(transaction, first.source)) {
    return "the Owner didn't sign it";
  }
  return undefined;
}

function ownerOfChallenge(
  config: Readonly<SignInConfig>,
  signed: unknown,
  nowMs: number,
): Result<string, SignInError> {
  const parsed =
    typeof signed === "string"
      ? Result.try(() => TransactionBuilder.fromXDR(signed, NETWORK_PASSPHRASE))
      : undefined;
  if (parsed === undefined || parsed.isErr() || "innerTransaction" in parsed.value) {
    return Result.err(
      new MalformedChallengeError({
        message: "The sign-in needs the SEP-10 challenge that the wallet signed.",
      }),
    );
  }
  const transaction = parsed.value;
  const problem = challengeProblem(config, transaction, nowMs);
  const owner = transaction.operations[0]?.source;
  if (problem !== undefined || owner === undefined) {
    return Result.err(
      new ChallengeRejectedError({ message: CHALLENGE_REJECTED, cause: problem ?? "no Owner" }),
    );
  }
  return Result.ok(owner);
}

function sessionFor(config: Readonly<SignInConfig>, owner: string, nowMs: number): Promise<string> {
  const iat = Math.floor(nowMs / 1000);
  return new SignJWT()
    .setProtectedHeader({ alg: SESSION_ALGORITHM })
    .setIssuer(issuer(config))
    .setSubject(owner)
    .setIssuedAt(iat)
    .setExpirationTime(iat + SESSION_SECONDS)
    .sign(secretKey(config));
}

async function ownerOfSession(
  config: Readonly<SignInConfig>,
  token: string,
  nowMs: number,
): Promise<string | undefined> {
  const verified = await Result.tryPromise(() =>
    jwtVerify(token, secretKey(config), {
      algorithms: [SESSION_ALGORITHM],
      issuer: issuer(config),
      currentDate: new Date(nowMs),
    }),
  );
  const owner = verified.isOk() ? verified.value.payload.sub : undefined;
  return typeof owner === "string" && StrKey.isValidEd25519PublicKey(owner) ? owner : undefined;
}

function secretKey({ sessionSecret }: Readonly<SignInConfig>): Uint8Array {
  return new TextEncoder().encode(sessionSecret);
}

export function isSignInChallenge(
  transaction: string,
  account: string,
  networkPassphrase: string,
): boolean {
  const parsed = Result.try(() => TransactionBuilder.fromXDR(transaction, networkPassphrase));
  if (parsed.isErr() || "innerTransaction" in parsed.value) {
    return false;
  }
  const { sequence, operations } = parsed.value;
  return (
    sequence === "0" &&
    operations.length > 0 &&
    operations.every((operation) => operation.type === "manageData") &&
    operations[0]?.source === account
  );
}

function webAuthEndpoint({ webAuthDomain }: Readonly<SignInConfig>): string {
  const [host] = webAuthDomain.split(":");
  return `${host === "localhost" ? "http" : "https"}://${webAuthDomain}/auth`;
}

function stellarToml(config: Readonly<SignInConfig>): string {
  const lines = [
    ["NETWORK_PASSPHRASE", NETWORK_PASSPHRASE],
    ["WEB_AUTH_ENDPOINT", webAuthEndpoint(config)],
    ["SIGNING_KEY", Keypair.fromSecret(config.signingKey).publicKey()],
  ].map(([key, value]) => `${key} = ${JSON.stringify(value)}`);
  return `${lines.join("\n")}\n`;
}

export type SignInService = ReturnType<typeof createSignInService>;

export function createSignInService({ now, randomBytes, ...config }: Readonly<SignInDeps>) {
  return {
    challenge: (account: string): Result<Challenge, NotAnOwnerError> =>
      challengeFor(config, {
        account,
        nonce: randomBytes(CHALLENGE_NONCE_BYTES),
        nowMs: now(),
      }).map((transaction) => ({ transaction, networkPassphrase: NETWORK_PASSPHRASE })),

    signIn: async (signedChallenge: unknown): Promise<Result<Session, SignInError>> => {
      const owner = ownerOfChallenge(config, signedChallenge, now());
      if (owner.isErr()) {
        return owner;
      }
      return Result.ok({ owner: owner.value, token: await sessionFor(config, owner.value, now()) });
    },

    stellarToml: (): string => stellarToml(config),

    ownerOfSession: (token: string | undefined): Promise<string | undefined> =>
      token === undefined ? Promise.resolve(undefined) : ownerOfSession(config, token, now()),
  };
}

function issuer({ webAuthDomain }: Readonly<SignInConfig>): string {
  return `https://${webAuthDomain}/auth`;
}
