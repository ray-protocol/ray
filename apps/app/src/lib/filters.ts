import { isEvmChainName } from "@rayprotocol/core/chains";
import type { EvmChainName } from "@rayprotocol/core/chains";

export const ALL = "all";

export const parseWalletParam = (value: unknown): number | undefined =>
  typeof value === "number" && Number.isInteger(value) && value >= 0 ? value : undefined;

export const parseChainParam = (value: unknown): EvmChainName | undefined =>
  typeof value === "string" && isEvmChainName(value) ? value : undefined;

export type PaymentsSearch = {
  readonly wallet?: number;
  readonly chain?: EvmChainName;
};

export type WithdrawSearch = { readonly wallet?: number };
