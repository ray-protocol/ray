import { Link, useRouter } from "@tanstack/react-router";
import { Suspense } from "react";
import type { ReactNode } from "react";
import type { ChainBalance } from "@rayprotocol/core/activity";
import { ChainBalances, REFRESH_SECONDS, unreadNotice } from "@/components/chain-balances";
import { LoadFailed } from "@/components/load-failed";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { CreateWalletButton } from "@/components/wallet-name-dialog";
import type { Limited, UnifiedWallet } from "@rayprotocol/core/owners";
import type { OwnerData } from "@/lib/use-owner-data";
import { useRefreshed } from "@/lib/use-refreshed";
import type { Refreshed } from "@/lib/use-refreshed";
import type { Wire } from "@/lib/wire";
import type { OwnerBalances } from "@/server/activity";

type WalletsProps = {
  readonly data: OwnerData;
  readonly balances: Promise<Wire<OwnerBalances>>;
  readonly refresh: () => Promise<Wire<OwnerBalances> | undefined>;
  readonly onWalletCreated: (index: number) => void;
};

const middle = (address: string) => `${address.slice(0, 8)}…${address.slice(-6)}`;

type LoadedBalances = Wire<OwnerBalances>;

type BalancesState = Refreshed<LoadedBalances> | undefined;

const balancesOf = (state: BalancesState, index: number) => {
  if (state === undefined) {
    return undefined;
  }
  return state.value.ok
    ? (state.value.value.wallets.find((wallet) => wallet.index === index)?.chains ?? [])
    : [];
};

function WalletCard({
  wallet,
  balances,
}: {
  readonly wallet: UnifiedWallet;
  readonly balances: ReadonlyArray<ChainBalance> | undefined;
}) {
  return (
    <li className="min-w-0">
      <Link
        to="/wallets/$walletIndex"
        params={{ walletIndex: wallet.index }}
        className="flex h-full flex-col gap-4 border bg-card p-4 transition-colors duration-150 hover:border-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="text-sm font-medium [overflow-wrap:anywhere]">{wallet.name}</span>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs text-muted-foreground">Wallet ID</span>
          <code className="font-mono text-[13px] [overflow-wrap:anywhere]">{wallet.walletId}</code>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs text-muted-foreground">EVM Receiving address</span>
          <code className="truncate font-mono text-[13px]" title={wallet.receivingAddress}>
            {middle(wallet.receivingAddress)}
          </code>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs text-muted-foreground">Stellar Receiving address</span>
          <code className="truncate font-mono text-[13px]" title={wallet.stellarReceivingAddress}>
            {middle(wallet.stellarReceivingAddress)}
          </code>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs text-muted-foreground">USDC balance</span>
          <ChainBalances balances={balances} className="text-[13px]" />
        </div>
      </Link>
    </li>
  );
}

function BalanceNotices({ state }: { readonly state: BalancesState }) {
  const router = useRouter();
  if (state === undefined) {
    return null;
  }
  if (!state.value.ok) {
    return (
      <LoadFailed
        what="balances"
        message={state.value.message}
        onRetry={() => void router.invalidate()}
      />
    );
  }
  const notices = [
    state.failed
      ? `Ray couldn’t refresh the balances. It tries again in ${REFRESH_SECONDS} seconds.`
      : undefined,
    unreadNotice(state.value.value.wallets.flatMap((wallet) => wallet.chains)),
  ].filter((notice) => notice !== undefined);
  return notices.length === 0 ? null : (
    <p role="status" className="text-xs text-muted-foreground">
      {notices.join(" ")}
    </p>
  );
}

function WalletGrid({
  wallets,
  state,
}: {
  readonly wallets: Limited<UnifiedWallet>;
  readonly state: BalancesState;
}) {
  return (
    <>
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {wallets.items.map((wallet) => (
          <WalletCard
            key={wallet.index}
            wallet={wallet}
            balances={balancesOf(state, wallet.index)}
          />
        ))}
      </ul>
      <BalanceNotices state={state} />
    </>
  );
}

function LiveWalletGrid({
  wallets,
  balances,
  refresh,
}: {
  readonly wallets: Limited<UnifiedWallet>;
  readonly balances: Promise<Wire<OwnerBalances>>;
  readonly refresh: () => Promise<Wire<OwnerBalances> | undefined>;
}) {
  const state = useRefreshed(balances, refresh, () => REFRESH_SECONDS * 1000);
  return <WalletGrid wallets={wallets} state={state} />;
}

function WalletList({
  wallets,
  balances,
  refresh,
  create,
}: {
  readonly wallets: Limited<UnifiedWallet>;
  readonly balances: Promise<Wire<OwnerBalances>>;
  readonly refresh: () => Promise<Wire<OwnerBalances> | undefined>;
  readonly create: ReactNode;
}) {
  if (wallets.items.length === 0) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>No Unified Wallets yet</EmptyTitle>
          <EmptyDescription>
            Buyers pay into a Unified Wallet’s Receiving address, and your x402 server uses its
            Wallet ID. Nothing is deployed before you withdraw.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>{create}</EmptyContent>
      </Empty>
    );
  }
  return (
    <Suspense fallback={<WalletGrid wallets={wallets} state={undefined} />}>
      <LiveWalletGrid wallets={wallets} balances={balances} refresh={refresh} />
    </Suspense>
  );
}

export function Wallets({ data, balances, refresh, onWalletCreated }: WalletsProps) {
  const { wallets } = data;
  const full = wallets.items.length >= wallets.limit;

  const create = <CreateWalletButton data={data} onCreated={onWalletCreated} disabled={full} />;

  const actions = full ? (
    <Badge variant="outline">
      {wallets.items.length} of {wallets.limit} used
    </Badge>
  ) : (
    create
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Unified Wallets"
        description="Each Unified Wallet has its own Receiving addresses: one for Base Sepolia, Arbitrum Sepolia and Arc testnet, and one for Stellar testnet."
        actions={wallets.items.length > 0 ? actions : undefined}
      />
      <WalletList wallets={wallets} balances={balances} refresh={refresh} create={create} />
    </div>
  );
}
