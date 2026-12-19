import { TaggedError } from "better-result";

export class WalletError extends TaggedError("WalletError")<{
  step: "connect" | "sign" | "disconnect";
  message: string;
  cause: unknown;
}> {}

export class WalletClosedError extends TaggedError("WalletClosedError")<{
  message: string;
}> {}
