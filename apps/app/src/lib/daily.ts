import { usdcDecimal, usdcOn } from "@rayprotocol/core/usdc";
import type { PaymentWithWallet } from "@rayprotocol/core/activity";

export type DailyTotal = { readonly dayStart: number; readonly total: number };

const DAY_MS = 86_400_000;

const startOfDay = (ms: number): number => {
  const date = new Date(ms);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
};

export function dailyReceived(
  payments: ReadonlyArray<PaymentWithWallet>,
  nowMs: number,
  days: number,
): ReadonlyArray<DailyTotal> {
  const today = startOfDay(nowMs);
  const first = today - (days - 1) * DAY_MS;
  return Array.from({ length: days }, (_, offset) => {
    const dayStart = first + offset * DAY_MS;
    const total = payments
      .filter((payment) => startOfDay(payment.paidAt) === dayStart)
      .reduce(
        (sum, payment) => sum + Number(usdcDecimal(usdcOn(payment.chain, payment.amount))),
        0,
      );
    return { dayStart, total };
  });
}
