import { Networks } from "@stellar/stellar-base";
import type { Address } from "viem";

export type EvmChain = {
  readonly kind: "evm";
  readonly slug: string;
  readonly name: string;
  readonly network: `eip155:${number}`;
  readonly chainId: number;
  readonly cctpDomain: number;
  readonly usdc: Address;
  readonly usdcDecimals: 6;
  readonly explorer: string;
  readonly publicRpcUrl: string;
  readonly paymentsFromBlock: number;
};

export type StellarChain = {
  readonly kind: "stellar";
  readonly slug: string;
  readonly name: string;
  readonly network: `stellar:${string}`;
  readonly cctpDomain: number;
  readonly usdc: string;
  readonly usdcDecimals: 7;
  readonly explorer: string;
  readonly rpcUrl: string;
  readonly networkPassphrase: string;
};

export type RayChain = EvmChain | StellarChain;

export const STELLAR_TESTNET = {
  kind: "stellar",
  slug: "stellar-testnet",
  name: "Stellar testnet",
  network: "stellar:testnet",
  rpcUrl: "https://soroban-testnet.stellar.org",
  networkPassphrase: Networks.TESTNET,
  cctpDomain: 27,
  messageTransmitter: "CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY",
  tokenMessengerMinter: "CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP",
  cctpForwarder: "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ",
  usdc: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  usdcDecimals: 7,
  usdcIssuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  rayRouter: "CD4MVQGHHMAZZU5LVBJCVXGZDM34K4XDGSV6MSZ2YXQ3KDA5R5ZIPTTA",
  rayController: "CDFFX6EMWSO2IS3HJIGRYRGW4GFJBLOUXQW76PRY44NXWL4DJ2TJTNM5",
  explorer: "https://stellar.expert/explorer/testnet",
} as const;

export const RAY_CHAINS = {
  testnet: [
    {
      kind: "evm",
      slug: "base-sepolia",
      name: "Base Sepolia",
      network: "eip155:84532",
      chainId: 84_532,
      cctpDomain: 6,
      usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
      usdcDecimals: 6,
      explorer: "https://sepolia.basescan.org",
      publicRpcUrl: "https://sepolia.base.org",
      paymentsFromBlock: 73_438_656,
    },
    {
      kind: "evm",
      slug: "arbitrum-sepolia",
      name: "Arbitrum Sepolia",
      network: "eip155:421614",
      chainId: 421_614,
      cctpDomain: 3,
      usdc: "0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d",
      usdcDecimals: 6,
      explorer: "https://sepolia.arbiscan.io",
      publicRpcUrl: "https://sepolia-rollup.arbitrum.io/rpc",
      paymentsFromBlock: 338_771_556,
    },
    {
      kind: "evm",
      slug: "arc-testnet",
      name: "Arc testnet",
      network: "eip155:5042002",
      chainId: 5_042_002,
      cctpDomain: 26,
      usdc: "0x3600000000000000000000000000000000000000",
      usdcDecimals: 6,
      explorer: "https://testnet.arcscan.app",
      publicRpcUrl: "https://rpc.testnet.arc.io",
      paymentsFromBlock: 78_003_402,
    },
    STELLAR_TESTNET,
  ],
} as const satisfies Record<string, ReadonlyArray<RayChain>>;

export type RayEnv = keyof typeof RAY_CHAINS;

export type EvmTestnet = Extract<(typeof RAY_CHAINS.testnet)[number], EvmChain>;

export type EvmChainName = EvmTestnet["slug"];

export type RayTestnet = (typeof RAY_CHAINS.testnet)[number];

export type RayChainName = RayTestnet["slug"];

const isEvmChain = <Chain extends RayChain>(chain: Chain): chain is Extract<Chain, EvmChain> =>
  chain.kind === "evm";

const EVM_CHAINS = {
  testnet: RAY_CHAINS.testnet.filter(isEvmChain),
} as const satisfies Record<RayEnv, ReadonlyArray<EvmChain>>;

export const EVM_TESTNETS: ReadonlyArray<EvmTestnet> = EVM_CHAINS.testnet;

export function evmChains(env: RayEnv): ReadonlyArray<EvmChain> {
  return EVM_CHAINS[env];
}

export const CCTP_MESSAGE_TRANSMITTER: Address = "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275";

export const RAY_ROUTER_DEPLOYMENT = {
  deployer: "GBHIIKBWTOTNFFBMZLRY7MT7OOXQWUAEZSXK5QX7TUVZKECXHSVVDSGF",
  salt: "0000000000000000000000000000000000000000000000000000000000000000",
} as const;

export const RAY_CONTROLLER_DEPLOYMENT = {
  deployer: RAY_ROUTER_DEPLOYMENT.deployer,
  salt: "0000000000000000000000000000000000000000000000000000000000000002",
} as const;

export function isRayEnv(env: unknown): env is RayEnv {
  return typeof env === "string" && Object.hasOwn(RAY_CHAINS, env);
}

const EVM_TESTNET_BY_NAME: Readonly<Record<EvmChainName, EvmTestnet>> = {
  "base-sepolia": RAY_CHAINS.testnet[0],
  "arbitrum-sepolia": RAY_CHAINS.testnet[1],
  "arc-testnet": RAY_CHAINS.testnet[2],
};

export function evmTestnet(name: EvmChainName): EvmTestnet {
  return EVM_TESTNET_BY_NAME[name];
}

export function isEvmChainName(name: string): name is EvmChainName {
  return Object.hasOwn(EVM_TESTNET_BY_NAME, name);
}

const RAY_TESTNET_BY_NAME: Readonly<Record<RayChainName, RayTestnet>> = {
  ...EVM_TESTNET_BY_NAME,
  "stellar-testnet": STELLAR_TESTNET,
};

export function rayChain(name: RayChainName): RayTestnet {
  return RAY_TESTNET_BY_NAME[name];
}

export function isRayChainName(name: string): name is RayChainName {
  return Object.hasOwn(RAY_TESTNET_BY_NAME, name);
}

export function explorerTransaction(chain: Pick<RayChain, "explorer">, hash: string): string {
  return `${chain.explorer}/tx/${hash}`;
}

const STELLAR_CONTRACT = /^C[A-Z2-7]{55}$/;

const addressPage = (chain: Pick<RayChain, "kind">, address: string): string => {
  if (chain.kind === "evm") {
    return "address";
  }
  return STELLAR_CONTRACT.test(address) ? "contract" : "account";
};

export function explorerAddress(
  chain: Pick<RayChain, "kind" | "explorer">,
  address: string,
): string {
  return `${chain.explorer}/${addressPage(chain, address)}/${address}`;
}
