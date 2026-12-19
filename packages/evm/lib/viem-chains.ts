import type { EvmChainName } from "@rayprotocol/core/chains";
import { parseGwei } from "viem";
import type { Chain } from "viem";
import { estimateMaxPriorityFeePerGas } from "viem/actions";
import { arbitrumSepolia, arcTestnet, baseSepolia } from "viem/chains";

const ARC_MIN_MAX_FEE_PER_GAS = parseGwei("20");

const arcWithFeeFloor: Chain = {
  ...arcTestnet,
  fees: {
    estimateFeesPerGas: async ({ block, client, multiply, type }) => {
      if (type !== "eip1559" || typeof block.baseFeePerGas !== "bigint") {
        return null;
      }
      const maxPriorityFeePerGas = await estimateMaxPriorityFeePerGas(client, {
        chain: arcTestnet,
      });
      const estimate = multiply(block.baseFeePerGas) + maxPriorityFeePerGas;
      return {
        maxFeePerGas: estimate > ARC_MIN_MAX_FEE_PER_GAS ? estimate : ARC_MIN_MAX_FEE_PER_GAS,
        maxPriorityFeePerGas,
      };
    },
  },
};

export const VIEM_CHAINS: Readonly<Record<EvmChainName, Chain>> = {
  "base-sepolia": baseSepolia,
  "arbitrum-sepolia": arbitrumSepolia,
  "arc-testnet": arcWithFeeFloor,
};
