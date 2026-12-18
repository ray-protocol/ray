import { Networks } from "@stellar/stellar-sdk";
import type { Address } from "viem";

export const STELLAR_TESTNET = {
  rpcUrl: "https://soroban-testnet.stellar.org",
  networkPassphrase: Networks.TESTNET,
  domain: 27,
  messageTransmitter: "CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY",
  tokenMessengerMinter: "CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP",
  cctpForwarder: "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ",
  usdc: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  usdcIssuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  rayRouter: "CD4MVQGHHMAZZU5LVBJCVXGZDM34K4XDGSV6MSZ2YXQ3KDA5R5ZIPTTA",
} as const;

export const RAY_ROUTER_DEPLOYMENT = {
  deployer: "GBHIIKBWTOTNFFBMZLRY7MT7OOXQWUAEZSXK5QX7TUVZKECXHSVVDSGF",
  salt: "0000000000000000000000000000000000000000000000000000000000000000",
} as const;

export const EVM_MESSAGE_TRANSMITTER: Address = "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275";

export type EvmTestnet = {
  readonly name: "base-sepolia" | "arbitrum-sepolia" | "arc-testnet";
  readonly label: string;
  readonly chainId: number;
  readonly domain: number;
  readonly rpcUrl: string;
  readonly rpcUrlVariable: string;
  readonly usdc: Address;
  readonly explorerTx: string;
};

export type EvmTestnetName = EvmTestnet["name"];

export const EVM_TESTNETS: ReadonlyArray<EvmTestnet> = [
  {
    name: "base-sepolia",
    label: "Base Sepolia",
    chainId: 84_532,
    domain: 6,
    rpcUrl: "https://sepolia.base.org",
    rpcUrlVariable: "BASE_SEPOLIA_RPC_URL",
    usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    explorerTx: "https://sepolia.basescan.org/tx/",
  },
  {
    name: "arbitrum-sepolia",
    label: "Arbitrum Sepolia",
    chainId: 421_614,
    domain: 3,
    rpcUrl: "https://sepolia-rollup.arbitrum.io/rpc",
    rpcUrlVariable: "ARBITRUM_SEPOLIA_RPC_URL",
    usdc: "0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d",
    explorerTx: "https://sepolia.arbiscan.io/tx/",
  },
  {
    name: "arc-testnet",
    label: "Arc testnet",
    chainId: 5_042_002,
    domain: 26,
    rpcUrl: "https://rpc.testnet.arc.io",
    rpcUrlVariable: "ARC_TESTNET_RPC_URL",
    usdc: "0x3600000000000000000000000000000000000000",
    explorerTx: "https://testnet.arcscan.app/tx/",
  },
];

export const IRIS_SANDBOX = "https://iris-api-sandbox.circle.com";
