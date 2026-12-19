import { Result } from "better-result";
import { challengeFor, sessionFor } from "./api.ts";
import type { ApiError } from "./api.ts";
import { WalletError } from "./wallet-error.ts";
import type { WalletClosedError } from "./wallet-error.ts";

export type Session = { readonly owner: string; readonly token: string };

export type SignInStep = "connecting" | "signing" | "checking";

const STORAGE_KEY = "ray.session";

const isSession = (value: unknown): value is Session =>
  typeof value === "object" &&
  value !== null &&
  "owner" in value &&
  typeof value.owner === "string" &&
  "token" in value &&
  typeof value.token === "string";

export function savedSession(): Session | undefined {
  return Result.try(() => {
    const value: unknown = JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "null");
    return isSession(value) ? value : undefined;
  }).unwrapOr(undefined);
}

export function saveSession(session: Session): void {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function forgetSession(): void {
  sessionStorage.removeItem(STORAGE_KEY);
}

export function loadWallet() {
  return Result.tryPromise({
    try: () => import("./wallet.ts"),
    catch: (cause) =>
      new WalletError({
        step: "connect",
        message: "The wallet code didn't load. Reload the page and try again",
        cause,
      }),
  });
}

export function signIn(
  onStep: (step: SignInStep) => void,
): Promise<Result<Session, WalletError | WalletClosedError | ApiError>> {
  return Result.gen(async function* () {
    onStep("connecting");
    const { connectWallet, signChallenge } = yield* Result.await(loadWallet());
    const owner = yield* Result.await(connectWallet());
    const challenge = yield* Result.await(challengeFor(owner));
    onStep("signing");
    const signed = yield* Result.await(
      signChallenge(challenge.transaction, owner, challenge.networkPassphrase),
    );
    onStep("checking");
    const token = yield* Result.await(sessionFor(signed));
    return Result.ok({ owner, token });
  });
}
