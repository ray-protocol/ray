import { usdcDecimal } from "@rayprotocol/core/usdc";

const USDC = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 6 });

const isNumeric = (value: string): value is `${number}` => /^\d+\.\d+$/.test(value);

export function formatUsdc(units: string): string {
  const decimal = usdcDecimal(units);
  return isNumeric(decimal) ? USDC.format(decimal) : decimal;
}
