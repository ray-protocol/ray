import { PauseIcon, PlayIcon } from "lucide-react";
import { useState } from "react";
import bnb from "@/assets/logos/chain-bnb.svg?url";
import ethereum from "@/assets/logos/chain-ethereum.svg?url";
import optimism from "@/assets/logos/chain-optimism.svg?url";
import solana from "@/assets/logos/chain-solana.svg?url";
import { StellarIcon } from "@/components/brand/marks";
import { Button } from "@/components/ui/button";
import { CHAIN_LOGOS } from "@/lib/logos";

type OrbitChain = { readonly name: string; readonly logo: string };

type Ring = {
  readonly radius: number;
  readonly turn: string;
  readonly chains: ReadonlyArray<OrbitChain>;
};

const PULSE_GAP_SECONDS = 1.4;

const RINGS: ReadonlyArray<Ring> = [
  {
    radius: 24,
    turn: "70s",
    chains: [
      { name: "Base", logo: CHAIN_LOGOS["base-sepolia"] },
      { name: "Solana", logo: solana },
      { name: "Arbitrum", logo: CHAIN_LOGOS["arbitrum-sepolia"] },
    ],
  },
  {
    radius: 41,
    turn: "110s",
    chains: [
      { name: "Ethereum", logo: ethereum },
      { name: "Arc", logo: CHAIN_LOGOS["arc-testnet"] },
      { name: "Optimism", logo: optimism },
      { name: "BNB Chain", logo: bnb },
    ],
  },
];

const ALL_CHAINS = RINGS.flatMap((ring) => ring.chains.map((chain) => chain.name));
const PULSE_CYCLE_SECONDS = ALL_CHAINS.length * PULSE_GAP_SECONDS;
const ORBIT_LABEL = `${ALL_CHAINS.slice(0, -1).join(", ")} and ${ALL_CHAINS.at(-1) ?? ""} orbiting Stellar`;

const ringOffset = (ringIndex: number): number =>
  RINGS.slice(0, ringIndex).reduce((count, ring) => count + ring.chains.length, 0);

const pulseOrder = (ringIndex: number, chainIndex: number): number =>
  ((ringOffset(ringIndex) + chainIndex) * 3) % ALL_CHAINS.length;

export function ChainOrbit() {
  const [paused, setPaused] = useState(false);

  return (
    <div className="relative mx-auto w-full max-w-[30rem]">
      <div
        className="orbit"
        data-paused={paused ? "" : undefined}
        role="img"
        aria-label={ORBIT_LABEL}
      >
        {RINGS.map((ring, ringIndex) => (
          <div
            key={ring.radius}
            className="orbit-ring"
            data-reverse={ringIndex % 2 === 1 ? "" : undefined}
            style={{ animationDuration: ring.turn }}
          >
            <svg viewBox="-50 -50 100 100" className="orbit-spokes" aria-hidden="true">
              <circle r={ring.radius} className="orbit-track" />
              {ring.chains.map((chain, chainIndex) => {
                const angle = (360 / ring.chains.length) * chainIndex + ringIndex * 30;
                return (
                  <g key={chain.name} transform={`rotate(${angle})`}>
                    <path d={`M${ring.radius} 0H0`} className="orbit-spoke" />
                    <path
                      d={`M${ring.radius} 0H0`}
                      pathLength="100"
                      className="orbit-pulse"
                      style={{
                        animationDelay: `${pulseOrder(ringIndex, chainIndex) * PULSE_GAP_SECONDS}s`,
                        animationDuration: `${PULSE_CYCLE_SECONDS}s`,
                      }}
                    />
                  </g>
                );
              })}
            </svg>
            {ring.chains.map((chain, chainIndex) => {
              const angle = (360 / ring.chains.length) * chainIndex + ringIndex * 30;
              return (
                <div
                  key={chain.name}
                  className="orbit-slot"
                  style={{
                    transform: `rotate(${angle}deg) translateX(${ring.radius}cqw) rotate(${-angle}deg)`,
                  }}
                >
                  <div className="orbit-node" style={{ animationDuration: ring.turn }}>
                    <img src={chain.logo} alt="" width={28} height={28} />
                  </div>
                </div>
              );
            })}
          </div>
        ))}
        <div className="orbit-core">
          <span className="orbit-ping" aria-hidden="true" />
          <StellarIcon className="size-[42%]" />
        </div>
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        className="absolute right-0 bottom-0"
        aria-label={paused ? "Play animation" : "Pause animation"}
        onClick={() => setPaused((value) => !value)}
      >
        {paused ? <PlayIcon /> : <PauseIcon />}
      </Button>
    </div>
  );
}
