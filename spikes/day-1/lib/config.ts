// Testnet constants, from docs/research/build-facts.md.
export const STELLAR = {
  rpcUrl: "https://soroban-testnet.stellar.org",
  horizonUrl: "https://horizon-testnet.stellar.org",
  passphrase: "Test SDF Network ; September 2015",
  domain: 27,
  messageTransmitter: "CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY",
  tokenMessengerMinter: "CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP",
  cctpForwarder: "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ",
  usdcSac: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  usdcIssuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  explorer: "https://stellar.expert/explorer/testnet",
} as const;

export const BASE_SEPOLIA = {
  chainId: 84532,
  rpcUrl: process.env.BASE_SEPOLIA_RPC_URL || "https://sepolia.base.org",
  domain: 6,
  usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
  tokenMessenger: "0x8FE6B999Dc680CcFDD5Bf7EB0974218be2542DAA",
  messageTransmitter: "0xE737e5cEBEEBa77EFE34D4aa090756590b1CE275",
  explorer: "https://sepolia.basescan.org",
} as const;

export const IRIS = "https://iris-api-sandbox.circle.com";

/** What the spike's Base Sepolia key needs for check 1 delivery plus check 3. */
export const NEEDS = {
  wei: 2_000_000_000_000_000n, // 0.002 ETH: one deploy, two deliveries, two approve + burn pairs
  usdc: 2_000_000n, // two 1 USDC Fast Transfers
} as const;
