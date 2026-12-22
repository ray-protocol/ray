import { usdcDecimal } from "@rayprotocol/core/usdc";
import type { UsdcAmount } from "@rayprotocol/core/usdc";
import { LOCALE } from "./format.ts";

const USDC = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 7 });

const isNumeric = (value: string): value is `${number}` => /^\d+\.\d+$/.test(value);

export function formatUsdc(amount: UsdcAmount): string {
  const decimal = usdcDecimal(amount);
  return isNumeric(decimal) ? USDC.format(decimal) : decimal;
}

const MIN_DIGITS = 2;

const MAX_DIGITS = 7;

const COLUMN = new Map(
  Array.from({ length: MAX_DIGITS - MIN_DIGITS + 1 }, (_, index) => {
    const digits = MIN_DIGITS + index;
    return [
      digits,
      new Intl.NumberFormat(LOCALE, {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }),
    ] as const;
  }),
);

const digitsOf = (decimal: string): number =>
  Math.min(
    MAX_DIGITS,
    Math.max(MIN_DIGITS, (decimal.split(".")[1] ?? "").replace(/0+$/, "").length),
  );

export function formatUsdcColumn(amounts: ReadonlyArray<UsdcAmount>): ReadonlyArray<string> {
  const decimals = amounts.map(usdcDecimal);
  const digits = Math.max(MIN_DIGITS, ...decimals.map(digitsOf));
  const column = COLUMN.get(digits) ?? USDC;
  return decimals.map((decimal) => (isNumeric(decimal) ? column.format(decimal) : decimal));
}

const CENTS = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const TILE = new Intl.NumberFormat(LOCALE, {
  notation: "compact",
  maximumSignificantDigits: 3,
});

const PROSE = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 0, maximumFractionDigits: 7 });

export function formatUsdcProse(amount: UsdcAmount): string {
  const decimal = usdcDecimal(amount);
  return isNumeric(decimal) ? PROSE.format(decimal) : decimal;
}

export function formatUsdcTile(amount: UsdcAmount): string {
  const decimal = usdcDecimal(amount);
  if (!isNumeric(decimal)) {
    return decimal;
  }
  const value = Number(decimal);
  if (value > 0 && value < 0.01) {
    return "<0.01";
  }
  return value >= 10_000 ? TILE.format(decimal) : CENTS.format(decimal);
}

export function subtractUsdc(from: UsdcAmount, amount: UsdcAmount): UsdcAmount {
  const decimals = Math.max(from.decimals, amount.decimals);
  const scaled = (each: UsdcAmount) => BigInt(each.units) * 10n ** BigInt(decimals - each.decimals);
  const difference = scaled(from) - scaled(amount);
  return { units: (difference > 0n ? difference : 0n).toString(), decimals };
}
