import { EVM_TESTNETS, STELLAR_TESTNET, evmTestnet, explorerTransaction } from "../chains.ts";
import type { EvmChainName, RayChainName } from "../chains.ts";
import { sumUsdc, usdcOn, usdcTrimmed } from "../usdc.ts";
import type { UsdcAmount } from "../usdc.ts";
import {
  MIN_STELLAR_LEG_AMOUNT,
  allLegs,
  legStatus,
  stellarLegStatus,
  withdrawalStatusOf,
} from "../withdrawals/plan.ts";
import type {
  LegProgress,
  LegQuote,
  LegStatus,
  StellarLegFailure,
  StellarLegProgress,
  WithdrawalStatus,
} from "../withdrawals/plan.ts";
import { stellarReceivingAddress } from "../wallets.ts";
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

export type QuotedStellarLeg = {
  readonly chain: typeof STELLAR_TESTNET.slug;
  readonly name: string;
  readonly amount: string;
  readonly balance: string | undefined;
};

export type QuoteView = {
  readonly owner: string;
  readonly index: number;
  readonly walletId: string;
  readonly receivingAddress: string;
  readonly stellarReceivingAddress: string;
  readonly recipient: string;
  readonly transaction: string;
  readonly expiresAt: number;
  readonly legs: ReadonlyArray<QuotedLeg>;
  readonly stellarLeg: QuotedStellarLeg | undefined;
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

export type StellarLegView = {
  readonly chain: typeof STELLAR_TESTNET.slug;
  readonly name: string;
  readonly amount: string;
  readonly status: LegStatus;
  readonly failure: string | undefined;
};

export type WithdrawalView = {
  readonly id: string;
  readonly owner: string;
  readonly index: number;
  readonly walletId: string;
  readonly receivingAddress: string;
  readonly stellarReceivingAddress: string;
  readonly recipient: string;
  readonly createdAt: number;
  readonly status: WithdrawalStatus;
  readonly withdraw: TransactionLink;
  readonly legs: ReadonlyArray<LegView>;
  readonly stellarLeg: StellarLegView | undefined;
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

export const quotedStellarLeg = (
  leg: Pick<StellarLegProgress, "amount" | "balance">,
): QuotedStellarLeg => ({
  chain: STELLAR_TESTNET.slug,
  name: STELLAR_TESTNET.name,
  amount: leg.amount,
  balance: leg.balance,
});

const stellarUsdc = (units: string): string => usdcTrimmed(usdcOn(STELLAR_TESTNET.slug, units));

type AmountOn = { readonly chain: RayChainName; readonly amount: string };

export function withdrawalTotal({
  legs,
  stellarLeg,
}: {
  readonly legs: ReadonlyArray<AmountOn>;
  readonly stellarLeg: AmountOn | undefined;
}): UsdcAmount {
  return sumUsdc(allLegs(legs, stellarLeg).map(({ chain, amount }) => usdcOn(chain, amount)));
}

function stellarFailureText(amount: string, { reason, balance }: StellarLegFailure): string {
  switch (reason) {
    case "BelowMinimum":
      return `Nothing moved. The Leg asked for ${stellarUsdc(amount)} USDC, under the ${stellarUsdc(MIN_STELLAR_LEG_AMOUNT.toString())} USDC minimum, so the money stays in your Unified Wallet.`;
    case "AboveBalance":
      return `Nothing moved. The Stellar Receiving address held ${stellarUsdc(balance)} USDC and the Leg asked for ${stellarUsdc(amount)} USDC, so the money stays in your Unified Wallet.`;
    case "TransferFailed":
      return "Nothing moved. USDC refused the transfer to the recipient, for example because it has no USDC trustline, so the money stays in your Unified Wallet.";
    default: {
      const unreachable: never = reason;
      return unreachable;
    }
  }
}

function stellarLegView(leg: StellarLegProgress, rejected: string | undefined): StellarLegView {
  return {
    chain: STELLAR_TESTNET.slug,
    name: STELLAR_TESTNET.name,
    amount: leg.amount,
    status: rejected === undefined ? stellarLegStatus(leg) : "Failed",
    failure: leg.stage === "failed" ? stellarFailureText(leg.amount, leg.failure) : rejected,
  };
}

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
    mintAndForward:
      leg.stage === "minted" && leg.mint.hash !== undefined
        ? stellarLink(leg.mint.hash)
        : undefined,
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
  const stellarLeg =
    progress.stellarLeg === undefined ? undefined : stellarLegView(progress.stellarLeg, rejected);
  return {
    id,
    owner: progress.owner,
    index: progress.index,
    walletId: progress.walletId,
    receivingAddress: progress.receivingAddress,
    stellarReceivingAddress: stellarReceivingAddress(progress.walletId),
    recipient: progress.recipient,
    createdAt,
    status: withdrawalStatusOf(allLegs(legs, stellarLeg).map(({ status }) => status)),
    withdraw: stellarLink(progress.withdrawal.hash),
    legs,
    stellarLeg,
    note: rejected ?? stopped,
  };
}
