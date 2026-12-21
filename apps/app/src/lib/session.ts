import type { Challenge } from "@rayprotocol/core/sign-in";
import { Result } from "better-result";
import { callServer } from "./wire.ts";
import type { ServerError, Wire } from "./wire.ts";
import { WalletError } from "./wallet-error.ts";
import type { WalletClosedError } from "./wallet-error.ts";

export type SignInStep = "connecting" | "signing" | "checking";

export type SignInServer = {
  readonly challenge: (account: string) => Promise<Wire<Challenge>>;
  readonly signIn: (transaction: string) => Promise<Wire<string>>;
};

export function loadWallet() {
  return Result.tryPromise({
    try: () => import("./wallet.ts"),
    catch: (cause) =>
      new WalletError({
        step: "connect",
        message: "The wallet code didn’t load. Reload the page and try again.",
        cause,
      }),
  });
}

export function signInWithWallet(
  server: SignInServer,
  onStep: (step: SignInStep) => void,
): Promise<Result<string, WalletError | WalletClosedError | ServerError>> {
  return Result.gen(async function* () {
    onStep("connecting");
    const { connectWallet, signChallenge } = yield* Result.await(loadWallet());
    const account = yield* Result.await(connectWallet());
    const challenge = yield* Result.await(callServer(() => server.challenge(account)));
    onStep("signing");
    const signed = yield* Result.await(
      signChallenge(challenge.transaction, account, challenge.networkPassphrase),
    );
    onStep("checking");
    const owner = yield* Result.await(callServer(() => server.signIn(signed)));
    return Result.ok(owner);
  });
}
