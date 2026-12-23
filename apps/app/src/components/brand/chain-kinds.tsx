import type { RayTestnet } from "@rayprotocol/core/chains";
import { walletAddressOn } from "@rayprotocol/core/wallets";
import type { ReceivingAddress, WalletAddresses } from "@rayprotocol/core/wallets";
import type { ComponentType } from "react";
import ethereum from "@/assets/logos/chain-ethereum.svg?url";
import { StellarIcon } from "@/components/brand/marks";
import { cn } from "@/lib/utils";

type MarkProps = { readonly className?: string };

type KindInfo = {
  readonly name: string;
  readonly Mark: ComponentType<MarkProps>;
};

function EvmMark({ className }: MarkProps) {
  return <img src={ethereum} alt="" width={24} height={24} className={cn("size-6", className)} />;
}

const KINDS: Readonly<Record<RayTestnet["kind"], KindInfo>> = {
  evm: { name: "EVM", Mark: EvmMark },
  stellar: { name: "Stellar", Mark: StellarIcon },
};

export type AddressKind = {
  readonly kind: RayTestnet["kind"];
  readonly name: string;
  readonly Mark: ComponentType<MarkProps>;
  readonly chains: ReadonlyArray<RayTestnet>;
  readonly address: ReceivingAddress;
};

export function addressKinds(
  chains: ReadonlyArray<RayTestnet>,
  wallet: WalletAddresses,
): ReadonlyArray<AddressKind> {
  const kinds = [...new Set(chains.map((chain) => chain.kind))];
  return kinds.map((kind) => ({
    kind,
    ...KINDS[kind],
    chains: chains.filter((chain) => chain.kind === kind),
    address: walletAddressOn(wallet, kind),
  }));
}
