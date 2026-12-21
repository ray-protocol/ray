import bnb from "@/assets/logos/chain-bnb.svg?url";
import ethereum from "@/assets/logos/chain-ethereum.svg?url";
import optimism from "@/assets/logos/chain-optimism.svg?url";
import solana from "@/assets/logos/chain-solana.svg?url";
import { StellarIcon } from "@/components/brand/marks";
import { CHAIN_LOGOS } from "@/lib/logos";

type OrbitChain = { readonly name: string; readonly logo: string };

type Ring = {
  readonly radius: number;
  readonly turn: string;
  readonly chains: ReadonlyArray<OrbitChain>;
};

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
const ORBIT_LABEL = `${ALL_CHAINS.slice(0, -1).join(", ")} and ${ALL_CHAINS.at(-1) ?? ""} orbiting Stellar`;

export function ChainOrbit() {
  return (
    <div className="mx-auto w-full max-w-72 sm:max-w-[30rem]">
      <div className="orbit" role="img" aria-label={ORBIT_LABEL}>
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
          <StellarIcon className="size-[42%]" />
        </div>
      </div>
    </div>
  );
}
