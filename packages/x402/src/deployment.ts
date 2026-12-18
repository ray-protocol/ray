import { getContractAddress, type Address } from "viem";

/**
 * RayFactory's address, the same on every Ray chain (contracts/evm/script/DeployRayFactory.s.sol).
 * It moves whenever RayFactory's bytecode changes; the Foundry tests then print the new one.
 */
export const RAY_FACTORY: Address = "0x66364535823de7a54dDf277af8C156D33a9E7763";

/** The RayAccount that every Receiving address clones: RayFactory's first and only CREATE. */
export const RAY_ACCOUNT: Address = getContractAddress({ from: RAY_FACTORY, nonce: 1n });
