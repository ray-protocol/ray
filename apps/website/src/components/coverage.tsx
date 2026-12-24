import { ArrowRightIcon } from "@phosphor-icons/react/dist/ssr";
import { useState } from "react";
import type { ReactNode } from "react";
import tether from "#/assets/logos/tether.svg?url";
import usdc from "#/assets/logos/usdc.svg?url";
import { ChainIcon, StellarIcon } from "#/components/brand";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { CHAINS } from "#/lib/content";
import type { ChainId } from "#/lib/content";

const STABLECOINS = ["USDC", "USDT0", "USDe", "PYUSD", "EURC"] as const;
type Stablecoin = (typeof STABLECOINS)[number];

const COIN_LOGOS: Readonly<Partial<Record<Stablecoin, string>>> = { USDC: usdc, USDT0: tether };

const PROTOCOLS = {
  x402: { status: "402 Payment Required", header: "PAYMENT-REQUIRED: eyJ4NDAy…" },
  MPP: { status: "402 Payment Required", header: 'WWW-Authenticate: Payment id="…"' },
} as const;
type Protocol = keyof typeof PROTOCOLS;

const CHAIN_IDS: ReadonlyArray<ChainId> = [
  "base",
  "arbitrum",
  "ethereum",
  "optimism",
  "solana",
  "bnb",
  "arc",
];

const isStablecoin = (value: unknown): value is Stablecoin =>
  STABLECOINS.some((coin) => coin === value);

const isProtocol = (value: unknown): value is Protocol => value === "x402" || value === "MPP";

function Tile({
  title,
  children,
  className,
}: {
  readonly title: string;
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <li
      className={`flex flex-col gap-6 rounded-2xl border border-border bg-card p-6 sm:p-8 ${className ?? ""}`}
    >
      <h3 className="text-xl/7 tracking-tight">{title}</h3>
      {children}
    </li>
  );
}

function CoinMark({ coin }: { readonly coin: Stablecoin }) {
  const logo = COIN_LOGOS[coin];
  return logo === undefined ? null : (
    <img src={logo} alt="" width={20} height={20} loading="lazy" className="size-5" />
  );
}

function StablecoinTile() {
  const [coin, setCoin] = useState<Stablecoin>("USDT0");
  return (
    <Tile title="Any stablecoin" className="lg:col-span-6">
      <ToggleGroup
        value={[coin]}
        onValueChange={(values) => {
          const next = values.at(0);
          if (isStablecoin(next)) {
            setCoin(next);
          }
        }}
        aria-label="Stablecoin"
        className="flex-wrap"
      >
        {STABLECOINS.map((item) => (
          <ToggleGroupItem key={item} value={item}>
            {item}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <div className="mt-auto grid grid-cols-[1fr_auto_1fr] items-center gap-4 rounded-xl bg-background p-5">
        <span className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">Agent pays</span>
          <span
            key={coin}
            className="flex animate-in items-center gap-2 text-2xl font-medium tracking-tight duration-300 fade-in"
          >
            <CoinMark coin={coin} />
            25.00 {coin}
          </span>
        </span>
        <ArrowRightIcon className="size-5 text-muted-foreground" />
        <span className="flex flex-col gap-1">
          <span className="text-sm text-muted-foreground">You get</span>
          <span className="flex items-center gap-2 text-2xl font-medium tracking-tight">
            <CoinMark coin="USDC" />
            25.00 USDC
          </span>
        </span>
      </div>
    </Tile>
  );
}

function ProtocolTile() {
  const [protocol, setProtocol] = useState<Protocol>("x402");
  return (
    <Tile title="Any protocol" className="lg:col-span-6">
      <ToggleGroup
        value={[protocol]}
        onValueChange={(values) => {
          const next = values.at(0);
          if (isProtocol(next)) {
            setProtocol(next);
          }
        }}
        aria-label="Payment protocol"
      >
        <ToggleGroupItem value="x402">x402</ToggleGroupItem>
        <ToggleGroupItem value="MPP">MPP</ToggleGroupItem>
      </ToggleGroup>
      <pre
        key={protocol}
        className="mt-auto flex animate-in flex-col gap-1 overflow-x-auto rounded-xl bg-background p-5 font-mono text-[13px]/6 duration-300 fade-in"
      >
        <span className="text-muted-foreground">HTTP/1.1 {PROTOCOLS[protocol].status}</span>
        <span>{PROTOCOLS[protocol].header}</span>
      </pre>
    </Tile>
  );
}

export function Coverage() {
  return (
    <section id="coverage" className="section" style={{ "--h": 1, "--hm": 2 }}>
      <div className="wrap flex h-full flex-col gap-12">
        <h2 className="max-w-3xl text-[32px]/[1.1] tracking-[-0.03em] sm:text-5xl/[1.05]">
          Built for every way agents pay
        </h2>
        <ul
          className="grid flex-1 gap-4 lg:grid-cols-12 lg:grid-rows-[auto_1fr] lg:gap-6"
          data-ui=""
        >
          <Tile title="Any chain" className="lg:col-span-12">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <ul className="flex flex-wrap items-center gap-3">
                {CHAIN_IDS.map((chain) => (
                  <li
                    key={chain}
                    className="flex h-12 items-center gap-2.5 rounded-full bg-background pr-4 pl-2 text-[15px]"
                  >
                    <ChainIcon chain={chain} className="size-8 rounded-full" />
                    {CHAINS[chain].name}
                  </li>
                ))}
              </ul>
              <span className="flex items-center gap-3 text-[15px] text-muted-foreground">
                <ArrowRightIcon className="size-5" />
                <span className="grid size-8 place-items-center rounded-full bg-foreground text-background">
                  <StellarIcon className="size-4" />
                </span>
                <span className="text-foreground">Stellar</span>
              </span>
            </div>
          </Tile>
          <StablecoinTile />
          <ProtocolTile />
        </ul>
      </div>
    </section>
  );
}
