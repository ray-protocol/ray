export const USDC_DECIMALS = 6;

const UNIT = 10n ** BigInt(USDC_DECIMALS);

export function usdcDecimal(units: string): string {
  const amount = BigInt(units);
  return `${amount / UNIT}.${(amount % UNIT).toString().padStart(USDC_DECIMALS, "0")}`;
}
