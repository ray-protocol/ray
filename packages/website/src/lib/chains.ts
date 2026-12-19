export type RayTestnet = {
  readonly name: string;
  readonly chainId: number;
  readonly explorer: string;
};

export const RAY_TESTNETS: ReadonlyArray<RayTestnet> = [
  { name: "Base Sepolia", chainId: 84_532, explorer: "https://sepolia.basescan.org/address/" },
  { name: "Arbitrum Sepolia", chainId: 421_614, explorer: "https://sepolia.arbiscan.io/address/" },
  { name: "Arc testnet", chainId: 5_042_002, explorer: "https://testnet.arcscan.app/address/" },
];
