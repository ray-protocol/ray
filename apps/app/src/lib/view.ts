import { useMatchRoute } from "@tanstack/react-router";

export type View =
  | { readonly view: "overview" }
  | { readonly view: "wallets" }
  | { readonly view: "wallet"; readonly index: number }
  | { readonly view: "api-keys" };

export function useView(): View {
  const matchRoute = useMatchRoute();
  const wallet = matchRoute({ to: "/wallets/$walletIndex" });
  if (wallet !== false) {
    return { view: "wallet", index: wallet.walletIndex };
  }
  if (matchRoute({ to: "/wallets" }) !== false) {
    return { view: "wallets" };
  }
  if (matchRoute({ to: "/api-keys" }) !== false) {
    return { view: "api-keys" };
  }
  return { view: "overview" };
}
