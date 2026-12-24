export const SITE = {
  name: "Ray",
  url: "https://useray.xyz",
  title: "Ray: get paid by AI agents in any stablecoin, on any chain",
  description:
    "Let AI agents pay for your API in any stablecoin, on any chain. Ray pays the gas and keeps all the money in one Stellar wallet.",
  app: "https://testnet-app.useray.xyz",
  docs: "https://docs.useray.xyz",
  quickstart: "https://docs.useray.xyz/quickstart",
  github: "https://github.com/ray-protocol/ray",
  ogImage: "https://useray.xyz/og.png",
} as const;

export const pageUrl = (path: string): string => new URL(path, SITE.url).href;
