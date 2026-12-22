import { RAY_CHAINS } from "@rayprotocol/core/chains";
import type { RayChainName } from "@rayprotocol/core/chains";
import type { UnifiedWallet } from "@rayprotocol/core/owners";
import { ChainName } from "@/components/brand/marks";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ALL } from "@/lib/filters";

export function WalletFilter({
  wallets,
  value,
  onChange,
  includeAll,
}: {
  readonly wallets: ReadonlyArray<UnifiedWallet>;
  readonly value: number | undefined;
  readonly onChange: (wallet: number | undefined) => void;
  readonly includeAll: boolean;
}) {
  const items = [
    ...(includeAll ? [{ value: ALL, label: "All Unified Wallets" }] : []),
    ...wallets.map((wallet) => ({
      value: String(wallet.index),
      label: wallet.name,
    })),
  ];
  return (
    <Select
      items={items}
      value={value === undefined ? ALL : String(value)}
      onValueChange={(next) => onChange(next === ALL ? undefined : Number(next))}
    >
      <SelectTrigger aria-label="Unified Wallet" className="w-full min-w-48 sm:w-auto">
        <SelectValue>
          {(selected: string) => {
            const label = items.find((item) => item.value === selected)?.label ?? "";
            return includeAll ? (
              label
            ) : (
              <span className="truncate">
                <span className="text-muted-foreground">From </span>
                {label}
              </span>
            );
          }}
        </SelectValue>
      </SelectTrigger>
      <SelectContent className="w-auto min-w-(--anchor-width) max-w-(--available-width)">
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function ChainOption({ value }: { readonly value: string }) {
  const chain = RAY_CHAINS.testnet.find((candidate) => candidate.slug === value);
  return chain === undefined ? "All chains" : <ChainName chain={chain.slug} />;
}

export function ChainFilter({
  value,
  onChange,
}: {
  readonly value: RayChainName | undefined;
  readonly onChange: (chain: RayChainName | undefined) => void;
}) {
  const items = [
    { value: ALL, label: "All chains" },
    ...RAY_CHAINS.testnet.map((chain) => ({ value: chain.slug, label: chain.name })),
  ];
  return (
    <Select
      items={items}
      value={value ?? ALL}
      onValueChange={(next) =>
        onChange(RAY_CHAINS.testnet.find((chain) => chain.slug === next)?.slug)
      }
    >
      <SelectTrigger aria-label="Chain" className="w-full min-w-44 sm:w-auto">
        <SelectValue>{(selected: string) => <ChainOption value={selected} />}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            <ChainOption value={item.value} />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
