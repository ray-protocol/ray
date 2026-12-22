import { rayChain } from "./chains.ts";
import type { RayChainName } from "./chains.ts";

const USDC_DECIMALS = 6;

export type UsdcAmount = { readonly units: string; readonly decimals: number };

export function usdcDecimalsOn(chain: RayChainName): number {
  return rayChain(chain).usdcDecimals;
}

export function usdcOn(chain: RayChainName, units: string | bigint): UsdcAmount {
  return { units: units.toString(), decimals: usdcDecimalsOn(chain) };
}

export function usdcDecimal({ units, decimals }: UsdcAmount): string {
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

const AMOUNT = /^(\d+)(?:\.(\d+))?$/;

export function parseUsdc(text: string, decimals: number = USDC_DECIMALS): bigint | undefined {
  const [, whole, fraction = ""] = AMOUNT.exec(text.trim()) ?? [];
  return whole === undefined || fraction.length > decimals
    ? undefined
    : BigInt(whole) * 10n ** BigInt(decimals) + BigInt(fraction.padEnd(decimals, "0"));
}

export function usdcTrimmed(amount: UsdcAmount): string {
  const [whole = "0", fraction = ""] = usdcDecimal(amount).split(".");
  const trimmed = fraction.replace(/0+$/, "").padEnd(2, "0");
  return `${whole}.${trimmed}`;
}
