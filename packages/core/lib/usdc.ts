const USDC_DECIMALS = 6;

const UNIT = 10n ** BigInt(USDC_DECIMALS);

export function usdcDecimal(units: string): string {
  const amount = BigInt(units);
  return `${amount / UNIT}.${(amount % UNIT).toString().padStart(USDC_DECIMALS, "0")}`;
}

const AMOUNT = /^(\d+)(?:\.(\d{1,6}))?$/;

export function parseUsdc(text: string): bigint | undefined {
  const [, whole, fraction = ""] = AMOUNT.exec(text.trim()) ?? [];
  return whole === undefined
    ? undefined
    : BigInt(whole) * UNIT + BigInt(fraction.padEnd(USDC_DECIMALS, "0"));
}
