import { Networks, StellarWalletsKit } from "@creit-tech/stellar-wallets-kit";
import { defaultModules } from "@creit-tech/stellar-wallets-kit/modules/utils";
import { Result } from "better-result";
import { WalletClosedError, WalletError } from "./wallet-error.ts";

const MODAL_CLOSED = -1;

const isModalClosed = (cause: unknown): boolean =>
  typeof cause === "object" && cause !== null && "code" in cause && cause.code === MODAL_CLOSED;

const G_ADDRESS = /^G[A-Z2-7]{55}$/;

StellarWalletsKit.init({
  modules: defaultModules(),
  network: Networks.TESTNET,
  theme: {
    background: "#ffffff",
    "background-secondary": "#f3f3f3",
    "foreground-strong": "#232323",
    foreground: "#232323",
    "foreground-secondary": "#686868",
    primary: "#232323",
    "primary-foreground": "#ffffff",
    transparent: "rgba(0, 0, 0, 0)",
    lighter: "#fafafa",
    light: "#f3f3f3",
    "light-gray": "#e3e3e3",
    gray: "#686868",
    danger: "#c4321f",
    border: "#e3e3e3",
    shadow: "0 12px 32px rgba(35, 35, 35, 0.12)",
    "border-radius": "4px",
    "font-family": '"Geist Variable", system-ui, sans-serif',
  },
});

const reason = (cause: unknown): string =>
  typeof cause === "object" && cause !== null && "message" in cause
    ? String(cause.message)
    : String(cause);

export async function connectWallet(): Promise<Result<string, WalletError | WalletClosedError>> {
  const connected = await Result.tryPromise({
    try: () => StellarWalletsKit.authModal(),
    catch: (cause) =>
      isModalClosed(cause)
        ? new WalletClosedError({ message: "You closed the wallet picker" })
        : new WalletError({
            step: "connect",
            message: `The wallet didn't connect: ${reason(cause)}`,
            cause,
          }),
  });
  return connected.andThen(({ address }) =>
    G_ADDRESS.test(address)
      ? Result.ok(address)
      : Result.err(
          new WalletError({
            step: "connect",
            message: `Ray signs in G… accounts only, and the wallet gave "${address}"`,
            cause: address,
          }),
        ),
  );
}

export function signChallenge(
  transaction: string,
  address: string,
  networkPassphrase: string,
): Promise<Result<string, WalletError>> {
  return Result.tryPromise({
    try: async () =>
      (await StellarWalletsKit.signTransaction(transaction, { address, networkPassphrase }))
        .signedTxXdr,
    catch: (cause) =>
      new WalletError({
        step: "sign",
        message: `The wallet didn't sign the challenge: ${reason(cause)}`,
        cause,
      }),
  });
}

export function disconnectWallet(): Promise<Result<void, WalletError>> {
  return Result.tryPromise({
    try: () => StellarWalletsKit.disconnect(),
    catch: (cause) => new WalletError({ step: "connect", message: reason(cause), cause }),
  });
}
