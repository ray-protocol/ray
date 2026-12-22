import { rayChain } from "./chains.ts";
import type { RayChainName } from "./chains.ts";

const USDC_DECIMALS = 6;

const STELLAR_USDC_DECIMALS = 7;

const UNIT = 10n ** BigInt(USDC_DECIMALS);

export type UsdcAmount = { readonly units: string; readonly decimals: number };

export function usdcDecimalsOn(chain: RayChainName): number {
  return rayChain(chain).kind === "stellar" ? STELLAR_USDC_DECIMALS : USDC_DECIMALS;
}

export function usdcDecimal(units: string, decimals: number = USDC_DECIMALS): string {
  const amount = BigInt(units);
  const unit = 10n ** BigInt(decimals);
  return `${amount / unit}.${(amount % unit).toString().padStart(decimals, "0")}`;
}

export function sumUsdc(amounts: ReadonlyArray<UsdcAmount>): UsdcAmount {
  const decimals = Math.max(USDC_DECIMALS, ...amounts.map((amount) => amount.decimals));
  const units = amounts.reduce(
    (sum, amount) => sum + BigInt(amount.units) * 10n ** BigInt(decimals - amount.decimals),
    0n,
  );
  return { units: units.toString(), decimals };
}

const AMOUNT = /^(\d+)(?:\.(\d{1,6}))?$/;

export function parseUsdc(text: string): bigint | undefined {
  const [, whole, fraction = ""] = AMOUNT.exec(text.trim()) ?? [];
  return whole === undefined
    ? undefined
    : BigInt(whole) * UNIT + BigInt(fraction.padEnd(USDC_DECIMALS, "0"));
}

export function usdcTrimmed(units: string): string {
  const [whole = "0", fraction = ""] = usdcDecimal(units).split(".");
  const trimmed = fraction.replace(/0+$/, "").padEnd(2, "0");
  return `${whole}.${trimmed}`;
}
