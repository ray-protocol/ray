import { getContractAddress, type Address } from "viem";

export const RAY_FACTORY: Address = "0x149e6A765Bc046ddf6d93B12Ea4AF7A8C27E0d1E";

export const RAY_ACCOUNT: Address = getContractAddress({ from: RAY_FACTORY, nonce: 1n });
