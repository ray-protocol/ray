import { getAddress, getContractAddress } from "viem";
import type { Address } from "viem";
import rayFactory from "./ray-factory.json" with { type: "json" };

export const RAY_FACTORY: Address = getAddress(rayFactory.address);

export const RAY_ACCOUNT: Address = getContractAddress({ from: RAY_FACTORY, nonce: 1n });
