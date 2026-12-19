import { useEffect, useState } from "react";

export type Route =
  | { readonly view: "overview" }
  | { readonly view: "wallets" }
  | { readonly view: "wallet"; readonly index: number }
  | { readonly view: "api-keys" };

const WALLET_PATH = /^#\/wallets\/(\d+)$/;

export function routeOf(hash: string): Route {
  const wallet = WALLET_PATH.exec(hash);
  if (wallet?.[1] !== undefined) {
    return { view: "wallet", index: Number(wallet[1]) };
  }
  if (hash === "#/wallets") {
    return { view: "wallets" };
  }
  if (hash === "#/api-keys") {
    return { view: "api-keys" };
  }
  return { view: "overview" };
}

export function hrefOf(route: Route): string {
  switch (route.view) {
    case "overview":
      return "#/";
    case "wallets":
      return "#/wallets";
    case "wallet":
      return `#/wallets/${route.index}`;
    case "api-keys":
      return "#/api-keys";
    default: {
      const unreachable: never = route;
      return unreachable;
    }
  }
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => routeOf(window.location.hash));
  useEffect(() => {
    const changed = () => {
      setRoute(routeOf(window.location.hash));
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", changed);
    return () => window.removeEventListener("hashchange", changed);
  }, []);
  return route;
}
