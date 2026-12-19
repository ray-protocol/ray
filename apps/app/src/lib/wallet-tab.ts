export type WalletTab = "payments" | "withdrawals";

export const parseWalletTab = (value: unknown): WalletTab =>
  value === "withdrawals" ? "withdrawals" : "payments";

export type WalletSearch = { readonly tab?: WalletTab };
