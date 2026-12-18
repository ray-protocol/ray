import type { Address } from "viem";

export type RayChain = {
  readonly network: `eip155:${number}`;
  readonly name: string;
  readonly usdc: Address;
};

export const RAY_CHAINS = {
  testnet: [
    {
      network: "eip155:84532",
      name: "Base Sepolia",
      usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    },
    {
      network: "eip155:421614",
      name: "Arbitrum Sepolia",
      usdc: "0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d",
    },
    {
      network: "eip155:5042002",
      name: "Arc testnet",
      usdc: "0x3600000000000000000000000000000000000000",
    },
  ],
} as const satisfies Record<string, ReadonlyArray<RayChain>>;

export type RayEnv = keyof typeof RAY_CHAINS;

export function isRayEnv(env: unknown): env is RayEnv {
  return typeof env === "string" && Object.hasOwn(RAY_CHAINS, env);
}
