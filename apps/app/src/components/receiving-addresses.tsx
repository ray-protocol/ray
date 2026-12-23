import { RAY_CHAINS } from "@rayprotocol/core/chains";
import type { RayTestnet } from "@rayprotocol/core/chains";
import type { UnifiedWallet } from "@rayprotocol/core/owners";
import type { ReactNode } from "react";
import { addressKinds } from "@/components/brand/chain-kinds";
import { ChainIcon } from "@/components/brand/marks";
import { CopyButton } from "@/components/copy-button";
import { Logo } from "@/components/logo";
import { formatList, truncateMiddle } from "@/lib/format";

const STACK_LIMIT = 4;

function ChainStack({ chains }: { readonly chains: ReadonlyArray<RayTestnet> }) {
  if (chains.length < 2) {
    return null;
  }
  const shown = chains.slice(0, STACK_LIMIT);
  const hidden = chains.length - shown.length;
  const names = formatList(chains.map((chain) => chain.name));
  return (
    <span className="flex items-center" role="img" aria-label={`On ${names}`} title={names}>
      <span className="flex items-center gap-1">
        {shown.map((chain) => (
          <ChainIcon key={chain.slug} chain={chain.slug} className="size-4 rounded-full" />
        ))}
      </span>
      {hidden === 0 ? null : (
        <span className="ml-1.5 text-xs text-muted-foreground tabular-nums">+{hidden}</span>
      )}
    </span>
  );
}

type AddressRowProps = {
  readonly mark: ReactNode;
  readonly label: string;
  readonly suffix?: string;
  readonly value: string;
  readonly compact: boolean;
  readonly chains?: ReadonlyArray<RayTestnet>;
};

function AddressRow({ mark, label, suffix, value, compact, chains }: AddressRowProps) {
  return (
    <li className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
      <span className="grid size-6 shrink-0 place-items-center">{mark}</span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2 text-[13px] font-medium">
          {label}
          {suffix === undefined ? null : <span className="sr-only">{suffix}</span>}
          {chains === undefined ? null : <ChainStack chains={chains} />}
        </span>
        <code
          title={compact ? value : undefined}
          className={
            compact
              ? "truncate font-mono text-xs text-muted-foreground select-all"
              : "font-mono text-xs text-muted-foreground select-all [overflow-wrap:anywhere]"
          }
        >
          {compact ? truncateMiddle(value, 10, 8) : value}
        </code>
      </div>
      <CopyButton text={value} label={`Copy the ${label}${suffix ?? ""}`} />
    </li>
  );
}

type ReceivingAddressesProps = {
  readonly wallet: UnifiedWallet;
  readonly compact?: boolean;
  readonly showWalletId?: boolean;
};

export function ReceivingAddresses({
  wallet,
  compact = false,
  showWalletId = true,
}: ReceivingAddressesProps) {
  return (
    <ul className="flex flex-col divide-y divide-border/70">
      {showWalletId ? (
        <AddressRow
          mark={<Logo className="h-5 w-4" />}
          label="Wallet ID"
          value={wallet.walletId}
          compact={compact}
        />
      ) : null}
      {addressKinds(RAY_CHAINS.testnet, wallet).map(({ kind, name, Mark, chains, address }) => (
        <AddressRow
          key={kind}
          mark={<Mark className="size-6" />}
          label={name}
          suffix=" Receiving address"
          value={address}
          compact={compact}
          chains={chains}
        />
      ))}
    </ul>
  );
}
