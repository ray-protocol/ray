import { CaretRightIcon } from "@phosphor-icons/react";
import { RAY_CHAINS } from "@rayprotocol/core/chains";
import { ChainIcon } from "@/components/brand/marks";
import { Link, useRouter } from "@tanstack/react-router";
import { Suspense } from "react";
import type { ReactNode } from "react";
import type { ChainBalance } from "@rayprotocol/core/activity";
import {
  ChainBalances,
  REFRESH_SECONDS,
  TotalBalance,
  unreadNotice,
} from "@/components/chain-balances";
import { WalletScene } from "@/components/brand/illustrations";
import { CopyButton } from "@/components/copy-button";
import { LoadFailed } from "@/components/load-failed";
import { PageHeader } from "@/components/page-header";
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
import { formatCount, plural, seconds } from "@/lib/format";

type WalletsProps = {
  readonly data: OwnerData;
  readonly balances: Promise<Wire<OwnerBalances>>;
  readonly refresh: () => Promise<Wire<OwnerBalances> | undefined>;
  readonly onWalletCreated: (index: number) => void;
};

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

const hasFunds = (balances: ReadonlyArray<ChainBalance>): boolean =>
  balances.some((balance) => balance.status === "read" && BigInt(balance.balance) > 0n);

function WalletCard({
  wallet,
  balances,
}: {
  readonly wallet: UnifiedWallet;
  readonly balances: ReadonlyArray<ChainBalance> | undefined;
}) {
  return (
    <li className="relative flex h-full min-w-0 flex-col gap-5 rounded-xl bg-card p-5 ring-1 ring-border transition-shadow duration-150 has-[a:hover]:bg-muted/40 has-[a:hover]:ring-foreground/30 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-ring">
      <span className="flex items-center justify-between gap-2">
        <Link
          to="/wallets/$walletIndex"
          params={{ walletIndex: wallet.index }}
          className="text-[15px] font-medium outline-none [overflow-wrap:anywhere] after:absolute after:inset-0 after:rounded-xl"
        >
          {wallet.name}
        </Link>
        <CaretRightIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <span className="text-[13px] font-medium">Balance</span>
        <span className="flex min-h-9 items-baseline text-[28px]/9 font-medium tracking-tight tabular-nums">
          <TotalBalance balances={balances} />
        </span>
      </div>
      {balances !== undefined && !hasFunds(balances) ? (
        <span
          className="flex items-center gap-1.5 py-1.5"
          role="img"
          aria-label="No balance on any chain"
        >
          {RAY_CHAINS.testnet.map((chain) => (
            <ChainIcon key={chain.slug} chain={chain.slug} />
          ))}
        </span>
      ) : (
        <ChainBalances balances={balances} className="text-[13px]" />
      )}
      <span className="relative z-10 flex min-w-0 items-center gap-1 rounded-lg bg-muted py-0.5 pr-0.5 pl-3">
        <code className="min-w-0 flex-1 truncate py-1.5 font-mono text-xs select-all">
          {wallet.walletId}
        </code>
        <CopyButton text={wallet.walletId} label={`Copy the Wallet ID of ${wallet.name}`} />
      </span>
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
      ? `Ray couldn’t refresh the balances. It tries again in ${seconds(REFRESH_SECONDS)}.`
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
      <ul className="grid gap-4 md:grid-cols-2">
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
      <Empty className="ring-1 ring-border">
        <div className="h-32 w-full max-w-xs">
          <WalletScene />
        </div>
        <EmptyHeader>
          <EmptyTitle>No Unified Wallets yet</EmptyTitle>
          <EmptyDescription>
            Create one to get a Wallet ID and Receiving addresses.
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
    <div className="flex flex-wrap items-center gap-3">
      <p className="text-[13px] text-muted-foreground">
        You have {formatCount(wallets.items.length)} of{" "}
        {plural(wallets.limit, { one: "Unified Wallet", other: "Unified Wallets" })}, the most Ray
        allows.
      </p>
      {create}
    </div>
  ) : (
    create
  );

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Unified Wallets"
        actions={wallets.items.length > 0 ? actions : undefined}
      />
      <WalletList wallets={wallets} balances={balances} refresh={refresh} create={create} />
    </div>
  );
}
