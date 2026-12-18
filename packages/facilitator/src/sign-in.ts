import { Keypair, Networks, StrKey, TransactionBuilder, WebAuth } from "@stellar/stellar-sdk";
import { Result, TaggedError } from "better-result";
import { sign, verify } from "hono/jwt";

const CHALLENGE_SECONDS = 5 * 60;
const SESSION_SECONDS = 60 * 60;
const SESSION_ALGORITHM = "HS256";

export const NETWORK_PASSPHRASE = Networks.TESTNET;

export type SignInConfig = {
  readonly signingKey: string;
  readonly sessionSecret: string;
  readonly homeDomain: string;
  readonly webAuthDomain: string;
};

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

export function challengeFor(
  config: Readonly<SignInConfig>,
  account: string,
): Result<string, NotAnOwnerError> {
  if (!StrKey.isValidEd25519PublicKey(account)) {
    return Result.err(
      new NotAnOwnerError({
        account,
        message: `The Owner must be a G… Stellar address, got "${account}"`,
      }),
    );
  }
  return Result.ok(
    WebAuth.buildChallengeTx(
      Keypair.fromSecret(config.signingKey),
      account,
      config.homeDomain,
      CHALLENGE_SECONDS,
      NETWORK_PASSPHRASE,
      config.webAuthDomain,
    ),
  );
}

export function ownerOfChallenge(
  config: Readonly<SignInConfig>,
  transaction: unknown,
): Result<string, SignInError> {
  if (
    typeof transaction !== "string" ||
    Result.try(() => TransactionBuilder.fromXDR(transaction, NETWORK_PASSPHRASE)).isErr()
  ) {
    return Result.err(
      new MalformedChallengeError({
        message: "The body must be { transaction } with a signed SEP-10 challenge",
      }),
    );
  }
  const server = Keypair.fromSecret(config.signingKey).publicKey();
  return Result.try({
    try: () => {
      const { clientAccountID } = WebAuth.readChallengeTx(
        transaction,
        server,
        NETWORK_PASSPHRASE,
        config.homeDomain,
        config.webAuthDomain,
      );
      WebAuth.verifyChallengeTxSigners(
        transaction,
        server,
        NETWORK_PASSPHRASE,
        [clientAccountID],
        config.homeDomain,
        config.webAuthDomain,
      );
      return clientAccountID;
    },
    catch: (cause) => new ChallengeRejectedError({ message: CHALLENGE_REJECTED, cause }),
  }).andThen((owner) =>
    StrKey.isValidEd25519PublicKey(owner)
      ? Result.ok(owner)
      : Result.err(
          new ChallengeRejectedError({ message: CHALLENGE_REJECTED, cause: `${owner} isn't G…` }),
        ),
  );
}

export function sessionFor(
  config: Readonly<SignInConfig>,
  owner: string,
  nowMs: number,
): Promise<string> {
  const iat = Math.floor(nowMs / 1000);
  return sign(
    { iss: issuer(config), sub: owner, iat, exp: iat + SESSION_SECONDS },
    config.sessionSecret,
    SESSION_ALGORITHM,
  );
}

export async function ownerOfSession(
  config: Readonly<SignInConfig>,
  token: string,
): Promise<string | undefined> {
  const payload = await Result.tryPromise(() =>
    verify(token, config.sessionSecret, { alg: SESSION_ALGORITHM, iss: issuer(config) }),
  );
  const owner = payload.isOk() ? payload.value.sub : undefined;
  return typeof owner === "string" && StrKey.isValidEd25519PublicKey(owner) ? owner : undefined;
}

function issuer({ webAuthDomain }: Readonly<SignInConfig>): string {
  return `https://${webAuthDomain}/auth`;
}
