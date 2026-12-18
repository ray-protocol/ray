import { getContractAddress, type Address } from "viem";

export const RAY_FACTORY: Address = "0x66364535823de7a54dDf277af8C156D33a9E7763";

export const RAY_ACCOUNT: Address = getContractAddress({ from: RAY_FACTORY, nonce: 1n });
