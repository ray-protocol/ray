import { EVM_TESTNETS, STELLAR_TESTNET, evmTestnet, explorerTransaction } from "../chains.ts";
import type { EvmChainName } from "../chains.ts";
import { usdcOn, usdcTrimmed } from "../usdc.ts";
import { legStatus, withdrawalStatusOf } from "../withdrawals/plan.ts";
import type { LegProgress, LegQuote, LegStatus, WithdrawalStatus } from "../withdrawals/plan.ts";
import type { SignedProgress, SubmittedProgress } from "../withdrawals/withdrawals.ts";

export type TransactionLink = { readonly hash: string; readonly url: string };

export type QuoteWarning = {
  readonly kind: "noUsdcTrustline";
  readonly recipient: string;
  readonly message: string;
};

export type QuotedLeg = {
  readonly chain: EvmChainName;
  readonly name: string;
  readonly domain: number;
  readonly amount: string;
  readonly maxFee: string;
  readonly feeBps: number | undefined;
  readonly balance: string | undefined;
};

export type QuoteView = {
  readonly owner: string;
  readonly index: number;
  readonly walletId: string;
  readonly receivingAddress: string;
  readonly recipient: string;
  readonly transaction: string;
  readonly expiresAt: number;
  readonly legs: ReadonlyArray<QuotedLeg>;
  readonly warnings: ReadonlyArray<QuoteWarning>;
};

export type LegView = {
  readonly chain: EvmChainName;
  readonly name: string;
  readonly domain: number;
  readonly amount: string;
  readonly maxFee: string;
  readonly status: LegStatus;
  readonly receiveMessage: TransactionLink | undefined;
  readonly mintAndForward: TransactionLink | undefined;
  readonly failure: string | undefined;
};

export type WithdrawalView = {
  readonly id: string;
  readonly owner: string;
  readonly index: number;
  readonly walletId: string;
  readonly receivingAddress: string;
  readonly recipient: string;
  readonly createdAt: number;
  readonly status: WithdrawalStatus;
  readonly withdraw: TransactionLink;
  readonly legs: ReadonlyArray<LegView>;
  readonly note: string | undefined;
};

export const stellarLink = (hash: string): TransactionLink => ({
  hash,
  url: `${STELLAR_TESTNET.explorer}/tx/${hash}`,
});

export const chainOfDomain = (domain: number): EvmChainName | undefined =>
  EVM_TESTNETS.find((chain) => chain.cctpDomain === domain)?.slug;

export const quotedLeg = (leg: LegQuote): QuotedLeg => ({
  chain: leg.chain,
  name: evmTestnet(leg.chain).name,
  domain: leg.domain,
  amount: leg.amount,
  maxFee: leg.maxFee,
  feeBps: leg.feeBps,
  balance: leg.balance,
});

function failureOf(leg: LegProgress, rejected: string | undefined): string | undefined {
  if (leg.stage === "failed") {
    return `Nothing moved. The Receiving address held ${usdcTrimmed(usdcOn(leg.chain, leg.failure.balance))} USDC and the Leg asked for ${usdcTrimmed(usdcOn(leg.chain, leg.failure.amount))} USDC, so the money stays in your Unified Wallet.`;
  }
  return rejected;
}

function legView(leg: LegProgress, rejected: string | undefined): LegView {
  const chain = evmTestnet(leg.chain);
  return {
    chain: leg.chain,
    name: chain.name,
    domain: leg.domain,
    amount: leg.amount,
    maxFee: leg.maxFee,
    status: rejected === undefined ? legStatus(leg) : "Failed",
    receiveMessage:
      "delivery" in leg
        ? { hash: leg.delivery.hash, url: explorerTransaction(chain, leg.delivery.hash) }
        : undefined,
    mintAndForward: leg.stage === "minted" ? stellarLink(leg.mint.hash) : undefined,
    failure: failureOf(leg, rejected),
  };
}

export type StoredWithdrawal = {
  readonly id: string;
  readonly createdAt: number;
  readonly progress: SignedProgress | SubmittedProgress;
  readonly stopped: string | undefined;
  readonly rejected: string | undefined;
};

export function withdrawalView({
  id,
  createdAt,
  progress,
  stopped,
  rejected,
}: StoredWithdrawal): WithdrawalView {
  const legs = progress.legs.map((leg) => legView(leg, rejected));
  return {
    id,
    owner: progress.owner,
    index: progress.index,
    walletId: progress.walletId,
    receivingAddress: progress.receivingAddress,
    recipient: progress.recipient,
    createdAt,
    status: withdrawalStatusOf(legs.map(({ status }) => status)),
    withdraw: stellarLink(progress.withdrawal.hash),
    legs,
    note: rejected ?? stopped,
  };
}
