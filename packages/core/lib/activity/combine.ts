import type { EvmChainName } from "../chains.ts";
import type { ReceivedPayment } from "./activity.ts";

export type WalletPayments = {
  readonly index: number;
  readonly payments: ReadonlyArray<ReceivedPayment>;
};

export type PaymentFilter = {
  readonly wallet?: number | undefined;
  readonly chain?: EvmChainName | undefined;
};

export type PaymentWithWallet = ReceivedPayment & { readonly walletIndex: number };

export type CombinedPayments = {
  readonly payments: ReadonlyArray<PaymentWithWallet>;
  readonly count: number;
  readonly total: string;
};

export function combinePayments(
  wallets: ReadonlyArray<WalletPayments>,
  { wallet, chain }: PaymentFilter,
): CombinedPayments {
  const payments = wallets
    .filter((each) => wallet === undefined || each.index === wallet)
    .flatMap((each) => each.payments.map((payment) => ({ ...payment, walletIndex: each.index })))
    .filter((payment) => chain === undefined || payment.chain === chain)
    .toSorted((a, b) => b.paidAt - a.paidAt || b.logIndex - a.logIndex);
  return {
    payments,
    count: payments.length,
    total: payments.reduce((sum, payment) => sum + BigInt(payment.amount), 0n).toString(),
  };
}
