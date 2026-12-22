import { usdcDecimal } from "@rayprotocol/core/usdc";
import type { UsdcAmount } from "@rayprotocol/core/usdc";

const USDC = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 7 });

const isNumeric = (value: string): value is `${number}` => /^\d+\.\d+$/.test(value);

export function formatUsdc(amount: UsdcAmount): string {
  const decimal = usdcDecimal(amount);
  return isNumeric(decimal) ? USDC.format(decimal) : decimal;
}
