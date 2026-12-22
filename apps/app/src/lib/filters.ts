import { isRayChainName } from "@rayprotocol/core/chains";
import type { RayChainName } from "@rayprotocol/core/chains";

export const ALL = "all";

export const parseWalletParam = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : undefined;

export const parseChainParam = (value: unknown): RayChainName | undefined =>
  typeof value === "string" && isRayChainName(value) ? value : undefined;

export type PaymentsSearch = {
  readonly wallet?: number;
  readonly chain?: RayChainName;
};

export type WithdrawSearch = { readonly wallet?: number };
