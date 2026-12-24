import arbitrum from "#/assets/logos/chain-arbitrum.svg?url";
import arc from "#/assets/logos/chain-arc.svg?url";
import base from "#/assets/logos/chain-base.svg?url";
import bnb from "#/assets/logos/chain-bnb.svg?url";
import ethereum from "#/assets/logos/chain-ethereum.svg?url";
import optimism from "#/assets/logos/chain-optimism.svg?url";
import solana from "#/assets/logos/chain-solana.svg?url";

export type ChainId =
  | "base"
  | "arbitrum"
  | "ethereum"
  | "optimism"
  | "solana"
  | "bnb"
  | "arc"
  | "stellar";

type Chain = { readonly name: string; readonly logo: string | undefined };

export const CHAINS: Readonly<Record<ChainId, Chain>> = {
  base: { name: "Base", logo: base },
  arbitrum: { name: "Arbitrum", logo: arbitrum },
  ethereum: { name: "Ethereum", logo: ethereum },
  optimism: { name: "Optimism", logo: optimism },
  solana: { name: "Solana", logo: solana },
  bnb: { name: "BNB Chain", logo: bnb },
  arc: { name: "Arc", logo: arc },
  stellar: { name: "Stellar", logo: undefined },
};

export type Payment = {
  readonly id: string;
  readonly when: string;
  readonly wallet: string;
  readonly chain: ChainId;
  readonly from: string;
  readonly amount: number;
  readonly hash: string;
};

export const NEW_PAYMENTS: ReadonlyArray<Payment> = [
  {
    id: "p5",
    when: "Just now",
    wallet: "Translate API",
    chain: "optimism",
    from: "0xB51c…9e07",
    amount: 0.08,
    hash: "0x7e21…c94a",
  },
  {
    id: "p4",
    when: "Just now",
    wallet: "Search API",
    chain: "solana",
    from: "7xKp…2Fwq",
    amount: 0.02,
    hash: "4hQm…9vTz",
  },
  {
    id: "p3",
    when: "Just now",
    wallet: "Weather API",
    chain: "ethereum",
    from: "0x3F6d…0b2E",
    amount: 0.25,
    hash: "0x1a0f…77d3",
  },
  {
    id: "p2",
    when: "1 minute ago",
    wallet: "Translate API",
    chain: "arbitrum",
    from: "0x9a0E…c41F",
    amount: 0.12,
    hash: "0xd5c8…e210",
  },
  {
    id: "p1",
    when: "1 minute ago",
    wallet: "Weather API",
    chain: "base",
    from: "0x721b…81D3",
    amount: 0.01,
    hash: "0xd1be…b964",
  },
];

export const OLD_PAYMENTS: ReadonlyArray<Payment> = [
  {
    id: "o1",
    when: "4 minutes ago",
    wallet: "Search API",
    chain: "bnb",
    from: "0x0dA4…6c19",
    amount: 0.4,
    hash: "0x88b2…31fe",
  },
  {
    id: "o2",
    when: "6 minutes ago",
    wallet: "Weather API",
    chain: "stellar",
    from: "GDQ4…7KPA",
    amount: 0.01,
    hash: "b3f9…02ac",
  },
  {
    id: "o3",
    when: "9 minutes ago",
    wallet: "Search API",
    chain: "arc",
    from: "0x77eB…a3D0",
    amount: 0.05,
    hash: "0x5c0e…9d14",
  },
];

export const START_BALANCE = 1284.37;

export type Leg = { readonly chain: ChainId; readonly amount: number; readonly token: string };

export const LEGS: ReadonlyArray<Leg> = [
  { chain: "base", amount: 6.2, token: "USDC" },
  { chain: "arbitrum", amount: 4.11, token: "USDT0" },
  { chain: "ethereum", amount: 2.12, token: "EURC" },
  { chain: "solana", amount: 3.4, token: "USDC" },
  { chain: "optimism", amount: 1.75, token: "USDe" },
  { chain: "bnb", amount: 0.95, token: "PYUSD" },
];

export const usd = (n: number): string =>
  n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export type Question = { readonly question: string; readonly answer: string };

export const QUESTIONS: ReadonlyArray<Question> = [
  {
    question: "Which chains and stablecoins can agents pay with?",
    answer:
      "Any chain and any major stablecoin, such as USDC, USDT0, USDe, PYUSD and EURC. Ray moves every payment to Stellar for you.",
  },
  {
    question: "Do agents need a new wallet or plugin?",
    answer: "No. Agents pay with the client they already use. Ray pays the gas.",
  },
  {
    question: "Which payment protocols does Ray support?",
    answer: "x402 and MPP. You add Ray to your server once, and it accepts both.",
  },
  {
    question: "Who holds the money?",
    answer: "You do. Ray never holds your funds, and only your Stellar wallet can move them.",
  },
  {
    question: "How do I start?",
    answer: "Sign in with a Stellar wallet, create an API key and add the Ray SDK to your server.",
  },
];
