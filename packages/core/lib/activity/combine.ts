import type { RayChainName } from "../chains.ts";
import { sumUsdc, usdcDecimalsOn } from "../usdc.ts";
import type { UsdcAmount } from "../usdc.ts";
import type { ReceivedPayment } from "./activity.ts";

export type WalletPayments = {
  readonly index: number;
  readonly payments: ReadonlyArray<ReceivedPayment>;
};

export type PaymentFilter = {
  readonly wallet?: number | undefined;
  readonly chain?: RayChainName | undefined;
};

export type PaymentWithWallet = ReceivedPayment & { readonly walletIndex: number };

export type CombinedPayments = {
  readonly payments: ReadonlyArray<PaymentWithWallet>;
  readonly count: number;
  readonly total: UsdcAmount;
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
    total: sumUsdc(
      payments.map((payment) => ({
        units: payment.amount,
        decimals: usdcDecimalsOn(payment.chain),
      })),
    ),
  };
}
