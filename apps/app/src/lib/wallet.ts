import { Networks, StellarWalletsKit } from "@creit-tech/stellar-wallets-kit";
import type { SwkAppTheme } from "@creit-tech/stellar-wallets-kit/types";
import { defaultModules } from "@creit-tech/stellar-wallets-kit/modules/utils";
import { isSignInChallenge } from "@rayprotocol/core/sign-in";
import { Result } from "better-result";
import { currentTheme } from "./theme.ts";
import type { Theme } from "./theme.ts";
import { WalletClosedError, WalletError } from "./wallet-error.ts";

const MODAL_CLOSED = -1;

const isModalClosed = (cause: unknown): boolean =>
  typeof cause === "object" && cause !== null && "code" in cause && cause.code === MODAL_CLOSED;

const G_ADDRESS = /^G[A-Z2-7]{55}$/;

const KIT_THEMES = {
  light: {
    background: "#ffffff",
    "background-secondary": "#f3f3f3",
    "foreground-strong": "#111111",
    foreground: "#111111",
    "foreground-secondary": "#666666",
    primary: "#111111",
    "primary-foreground": "#f1f1f1",
    transparent: "rgba(0, 0, 0, 0)",
    lighter: "#fafafa",
    light: "#f3f3f3",
    "light-gray": "#e3e3e3",
    gray: "#666666",
    danger: "#c4321f",
    border: "#e3e3e3",
    shadow: "0 12px 32px rgba(17, 17, 17, 0.12)",
    "border-radius": "4px",
    "font-family": '"Geist Variable", system-ui, sans-serif',
  },
  dark: {
    background: "#141414",
    "background-secondary": "#1c1c1c",
    "foreground-strong": "#f1f1f1",
    foreground: "#f1f1f1",
    "foreground-secondary": "#9a9a9a",
    primary: "#f1f1f1",
    "primary-foreground": "#0a0a0a",
    transparent: "rgba(0, 0, 0, 0)",
    lighter: "#1a1a1a",
    light: "#1c1c1c",
    "light-gray": "#262626",
    gray: "#9a9a9a",
    danger: "#ff6b57",
    border: "#262626",
    shadow: "0 12px 32px rgba(0, 0, 0, 0.5)",
    "border-radius": "4px",
    "font-family": '"Geist Variable", system-ui, sans-serif',
  },
} as const satisfies Record<Theme, SwkAppTheme>;

StellarWalletsKit.init({
  modules: defaultModules(),
  network: Networks.TESTNET,
  theme: KIT_THEMES[currentTheme()],
});

const reason = (cause: unknown): string =>
  typeof cause === "object" && cause !== null && "message" in cause
    ? String(cause.message)
    : String(cause);

export async function connectWallet(): Promise<Result<string, WalletError | WalletClosedError>> {
  StellarWalletsKit.setTheme(KIT_THEMES[currentTheme()]);
  const connected = await Result.tryPromise({
    try: () => StellarWalletsKit.authModal(),
    catch: (cause) =>
      isModalClosed(cause)
        ? new WalletClosedError({ message: "You closed the wallet picker" })
        : new WalletError({
            step: "connect",
            message: "The wallet didn’t connect. Try again, or pick another wallet.",
            cause,
          }),
  });
  return connected.andThen(({ address }) =>
    G_ADDRESS.test(address)
      ? Result.ok(address)
      : Result.err(
          new WalletError({
            step: "connect",
            message: "Ray signs in G… accounts only. Pick an account that starts with G.",
            cause: address,
          }),
        ),
  );
}

export async function signChallenge(
  transaction: string,
  address: string,
  networkPassphrase: string,
): Promise<Result<string, WalletError>> {
  if (!isSignInChallenge(transaction, address, networkPassphrase)) {
    return Result.err(
      new WalletError({
        step: "sign",
        message:
          "Ray’s answer isn’t a SEP-10 challenge, so your wallet wasn’t asked to sign it. Reload the page and try again.",
        cause: transaction,
      }),
    );
  }
  return Result.tryPromise({
    try: async () =>
      (await StellarWalletsKit.signTransaction(transaction, { address, networkPassphrase }))
        .signedTxXdr,
    catch: (cause) =>
      new WalletError({
        step: "sign",
        message:
          "The wallet didn’t sign the challenge. Try again, and approve the request in your wallet.",
        cause,
      }),
  });
}

export function signWithdrawal(
  transaction: string,
  owner: string,
  networkPassphrase: string,
): Promise<Result<string, WalletError>> {
  return Result.tryPromise({
    try: async () =>
      (await StellarWalletsKit.signTransaction(transaction, { address: owner, networkPassphrase }))
        .signedTxXdr,
    catch: (cause) =>
      new WalletError({
        step: "sign",
        message:
          "Your wallet didn’t sign the withdrawal. Nothing was sent. Try again, and approve the request in your wallet.",
        cause,
      }),
  });
}

export function disconnectWallet(): Promise<Result<void, WalletError>> {
  return Result.tryPromise({
    try: () => StellarWalletsKit.disconnect(),
    catch: (cause) => new WalletError({ step: "disconnect", message: reason(cause), cause }),
  });
}
