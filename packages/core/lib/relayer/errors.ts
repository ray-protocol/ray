import { TaggedError } from "better-result";
import { UNIFIED_WALLETS_PER_OWNER } from "../wallets.ts";

export const WITHDRAWALS_PER_WALLET_PER_DAY = 10;

export class InvalidWalletError extends TaggedError("InvalidWalletError")<{
  owner: string;
  index: number;
  message: string;
}> {
  constructor(args: Readonly<{ owner: string; index: number; reason: "owner" | "index" }>) {
    super({
      owner: args.owner,
      index: args.index,
      message:
        args.reason === "owner"
          ? `${args.owner} isn't a Stellar G… account, and only a G… account owns Unified Wallets.`
          : `${args.index} isn't a Unified Wallet number. An Owner has numbers 0 to ${UNIFIED_WALLETS_PER_OWNER - 1}.`,
    });
  }
}

export class InvalidRecipientError extends TaggedError("InvalidRecipientError")<{
  recipient: string;
  message: string;
}> {
  constructor(args: Readonly<{ recipient: string }>) {
    super({
      ...args,
      message: `${args.recipient} can't receive a Withdrawal. Use a Stellar G…, C… or M… address that isn't the USDC contract or the CctpForwarder.`,
    });
  }
}

export class DailyLimitError extends TaggedError("DailyLimitError")<{
  owner: string;
  index: number;
  message: string;
}> {
  constructor(args: Readonly<{ owner: string; index: number }>) {
    super({
      ...args,
      message: `Unified Wallet ${args.index} already made ${WITHDRAWALS_PER_WALLET_PER_DAY} Withdrawals in the last 24 hours. Try again later.`,
    });
  }
}

export class QuoteLapsedError extends TaggedError("QuoteLapsedError")<{
  expiresAt: number;
  message: string;
}> {
  constructor(args: Readonly<{ expiresAt: number }>) {
    super({
      ...args,
      message: "This quote lapsed. A quote lasts 5 minutes. Ask for a new quote and sign it.",
    });
  }
}

export class QuoteTooLongError extends TaggedError("QuoteTooLongError")<{
  expiresAt: number;
  message: string;
}> {
  constructor(args: Readonly<{ expiresAt: number }>) {
    super({
      ...args,
      message:
        "This transaction stays valid for longer than the 5 minutes of a quote. Ask for a new quote and sign it.",
    });
  }
}

export class UnknownLegDomainError extends TaggedError("UnknownLegDomainError")<{
  domain: number;
  message: string;
}> {
  constructor(args: Readonly<{ domain: number }>) {
    super({
      ...args,
      message: `CCTP domain ${args.domain} isn't a Ray chain. Ray supports domains 3, 6 and 26.`,
    });
  }
}

export class WithdrawalNotFoundError extends TaggedError("WithdrawalNotFoundError")<{
  id: string;
  message: string;
}> {
  constructor(args: Readonly<{ id: string }>) {
    super({ ...args, message: `Ray has no Withdrawal ${args.id}.` });
  }
}

export class StoredWithdrawalError extends TaggedError("StoredWithdrawalError")<{
  id: string;
  message: string;
}> {
  constructor(args: Readonly<{ id: string }>) {
    super({ ...args, message: `The saved Withdrawal ${args.id} can't be read.` });
  }
}

export class OtherOwnerError extends TaggedError("OtherOwnerError")<{
  owner: string;
  signedIn: string;
  message: string;
}> {
  constructor(args: Readonly<{ owner: string; signedIn: string }>) {
    super({
      ...args,
      message: `This transaction withdraws from another Owner’s Unified Wallet, ${args.owner}. Sign in with that wallet to send it.`,
    });
  }
}
