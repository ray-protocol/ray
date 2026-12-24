import { StellarIcon } from "#/components/brand";
import { LinkButton } from "#/components/link-button";
import { CHAINS } from "#/lib/content";
import type { ChainId } from "#/lib/content";
import { SITE } from "#/lib/site";

type Ring = {
  readonly radius: number;
  readonly turn: string;
  readonly chains: ReadonlyArray<ChainId>;
};

const RINGS: ReadonlyArray<Ring> = [
  { radius: 24, turn: "70s", chains: ["base", "solana", "arbitrum"] },
  { radius: 41, turn: "110s", chains: ["ethereum", "arc", "optimism", "bnb"] },
];

const NAMES = RINGS.flatMap((ring) => ring.chains.map((chain) => CHAINS[chain].name));

const listed = (names: ReadonlyArray<string>) =>
  `${names.slice(0, -1).join(", ")} and ${names.at(-1) ?? ""}`;

function ChainOrbit() {
  return (
    <div className="orbit" role="img" aria-label={`${listed(NAMES)} orbiting Stellar`}>
      {RINGS.map((ring, ringIndex) => (
        <div
          key={ring.radius}
          className="orbit-ring"
          data-reverse={ringIndex % 2 === 1 ? "" : undefined}
          style={{ animationDuration: ring.turn }}
        >
          <svg viewBox="-50 -50 100 100" className="orbit-tracks" aria-hidden="true">
            <circle r={ring.radius} className="orbit-track" />
          </svg>
          {ring.chains.map((chain, chainIndex) => {
            const angle = (360 / ring.chains.length) * chainIndex + ringIndex * 30;
            return (
              <div
                key={chain}
                className="orbit-slot"
                style={{
                  transform: `rotate(${angle}deg) translateX(${ring.radius}cqw) rotate(${-angle}deg)`,
                }}
              >
                <div className="orbit-node" style={{ animationDuration: ring.turn }}>
                  <img src={CHAINS[chain].logo} alt="" width={28} height={28} loading="lazy" />
                </div>
              </div>
            );
          })}
        </div>
      ))}
      <div className="orbit-core">
        <StellarIcon className="size-[42%]" />
      </div>
    </div>
  );
}

export function Coverage() {
  return (
    <section id="get-started" className="section" style={{ "--h": 1 }}>
      <div className="wrap grid h-full content-start gap-10 sm:gap-12 lg:grid-cols-12 lg:content-center lg:items-center lg:gap-6">
        <div className="flex flex-col items-start gap-5 lg:col-span-5">
          <h2 className="max-w-xl text-[32px]/[1.05] tracking-[-0.04em] sm:text-6xl/[1]">
            Start getting paid on every chain
          </h2>
          <p className="text-lg/7 text-muted-foreground">Built for every way agents pay</p>
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-3">
            <LinkButton href={SITE.app} size="lg" className="h-12 px-6 text-[15px]">
              Get started
            </LinkButton>
            <LinkButton href={SITE.docs} variant="link" size="lg" className="h-12 px-2 text-[15px]">
              Read the docs
            </LinkButton>
          </div>
        </div>
        <div className="mx-auto w-full max-w-96 sm:max-w-[min(36rem,100svh-16rem)] lg:col-span-7 lg:mr-0 lg:max-w-[min(40rem,100svh-10rem)]">
          <ChainOrbit />
        </div>
      </div>
    </section>
  );
}
