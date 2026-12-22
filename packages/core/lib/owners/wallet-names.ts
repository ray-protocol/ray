import { Result, TaggedError } from "better-result";

export const WALLET_NAME_MAX_LENGTH = 32;

export class WalletNameEmptyError extends TaggedError("WalletNameEmptyError")<{
  message: string;
}> {
  constructor() {
    super({ message: "Enter a Wallet name, like Weather API." });
  }
}

export class WalletNameTooLongError extends TaggedError("WalletNameTooLongError")<{
  length: number;
  message: string;
}> {
  constructor(args: Readonly<{ length: number }>) {
    super({
      ...args,
      message: `Shorten the Wallet name to ${WALLET_NAME_MAX_LENGTH} characters. It has ${args.length}.`,
    });
  }
}

export type WalletNameError = WalletNameEmptyError | WalletNameTooLongError;

const GRAPHEMES = new Intl.Segmenter("en", { granularity: "grapheme" });

export function walletNameLength(name: string): number {
  return [...GRAPHEMES.segment(name.trim())].length;
}

export function parseWalletName(input: string): Result<string, WalletNameError> {
  const name = input.trim();
  const length = walletNameLength(name);
  if (length === 0) {
    return Result.err(new WalletNameEmptyError());
  }
  return length > WALLET_NAME_MAX_LENGTH
    ? Result.err(new WalletNameTooLongError({ length }))
    : Result.ok(name);
}
