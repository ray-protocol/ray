import type { EvmChainName } from "@rayprotocol/core/chains";
import arbitrum from "@/assets/logos/chain-arbitrum.svg?url";
import arc from "@/assets/logos/chain-arc.svg?url";
import base from "@/assets/logos/chain-base.svg?url";
import usdc from "@/assets/logos/token-usdc.svg?url";

export const CHAIN_LOGOS: Readonly<Record<EvmChainName, string>> = {
  "base-sepolia": base,
  "arbitrum-sepolia": arbitrum,
  "arc-testnet": arc,
};

export const USDC_LOGO: string = usdc;
