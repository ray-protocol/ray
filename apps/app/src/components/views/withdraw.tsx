import type { UnifiedWallet } from "@rayprotocol/core/owners";
import { useRouter } from "@tanstack/react-router";
import { Suspense, useState } from "react";
import type { ReactNode } from "react";
import {
  ChainBalances,
  REFRESH_SECONDS,
  TotalBalance,
  unreadNotice,
} from "@/components/chain-balances";
import { Copyable } from "@/components/copyable";
import { WalletFilter } from "@/components/filters";
import { LoadFailed } from "@/components/load-failed";
import { PageHeader } from "@/components/page-header";
import { useDashboard } from "@/components/shell/dashboard-context";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { UsdcIcon } from "@/components/brand/marks";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { WithdrawDesk } from "@/components/withdraw/withdraw-desk";
import { Withdrawals } from "@/components/withdraw/withdrawals";
import { useRefreshed } from "@/lib/use-refreshed";
import type { Refreshed } from "@/lib/use-refreshed";
import type { OwnerData } from "@/lib/use-owner-data";
import { inProgress, useWithdrawals } from "@/lib/use-withdrawals";
import type { Wire } from "@/lib/wire";
import type { OwnerBalances } from "@/server/activity";
import { plural } from "@/lib/format";
import { CreateWalletButton } from "@/components/wallet-name-dialog";

type Shown = Refreshed<Wire<OwnerBalances>> | undefined;

type WithdrawViewProps = {
  readonly data: OwnerData;
  readonly wallet: number | undefined;
  readonly onWallet: (wallet: number) => void;
  readonly balances: Promise<Wire<OwnerBalances>>;
  readonly refresh: () => Promise<Wire<OwnerBalances> | undefined>;
};

function Refreshing({
  balances,
  refresh,
  children,
}: {
  readonly balances: Promise<Wire<OwnerBalances>>;
  readonly refresh: () => Promise<Wire<OwnerBalances> | undefined>;
  readonly children: (shown: Shown) => ReactNode;
}) {
  return children(useRefreshed(balances, refresh, () => REFRESH_SECONDS * 1000));
}

function WalletBalances({
  wallet,
  chains,
}: {
  readonly wallet: UnifiedWallet;
  readonly chains: ReturnType<typeof chainsOf>;
}) {
  const notice = chains === undefined ? undefined : unreadNotice(chains);
  return (
    <Card>
      <CardHeader>
        <CardDescription className="flex items-center gap-1.5">
          <UsdcIcon />
          USDC balance
        </CardDescription>
        <CardTitle className="flex min-h-8 items-center text-2xl tabular-nums">
          <TotalBalance balances={chains} />
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <ChainBalances balances={chains} explorerFor={wallet} className="text-sm" />
        {notice === undefined ? null : (
          <p role="status" className="text-xs text-muted-foreground">
            {notice}
          </p>
        )}
        <Copyable label="EVM Receiving address" value={wallet.receivingAddress} compact />
        <Copyable
          label="Stellar Receiving address"
          value={wallet.stellarReceivingAddress}
          compact
        />
      </CardContent>
    </Card>
  );
}

const chainsOf = (shown: Shown, index: number) =>
  shown?.value.ok === true
    ? (shown.value.value.wallets.find((each) => each.index === index)?.chains ?? [])
    : undefined;

function Body({ wallet, shown }: { readonly wallet: UnifiedWallet; readonly shown: Shown }) {
  const router = useRouter();
  const { owner } = useDashboard();
  const [refreshKey, setRefreshKey] = useState(0);
  const withdrawals = useWithdrawals(owner, wallet.index, refreshKey);
  const chains = chainsOf(shown, wallet.index);
  const running = inProgress(withdrawals);
  return (
    <>
      {shown !== undefined && !shown.value.ok ? (
        <LoadFailed
          what="balances"
          message={shown.value.message}
          onRetry={() => void router.invalidate()}
        />
      ) : null}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <WithdrawDesk
          key={wallet.index}
          owner={owner}
          index={wallet.index}
          balances={chains}
          onSubmitted={() => setRefreshKey((key) => key + 1)}
        />
        <WalletBalances wallet={wallet} chains={chains} />
      </div>
      <section aria-labelledby="withdrawals-title" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <h2 id="withdrawals-title" className="text-lg">
            Withdrawals
          </h2>
          {running === 0 ? null : (
            <p role="status" className="text-sm text-muted-foreground">
              {plural(running, { one: "withdrawal", other: "withdrawals" })} in progress
            </p>
          )}
        </div>
        <Withdrawals withdrawals={withdrawals} />
      </section>
    </>
  );
}

export function Withdraw({ data, wallet, onWallet, balances, refresh }: WithdrawViewProps) {
  const wallets = data.wallets.items;
  const selected = wallets.find((each) => each.index === wallet) ?? wallets[0];
  if (selected === undefined) {
    return (
      <div className="flex flex-col gap-8">
        <PageHeader title="Withdraw" />
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>No Unified Wallets to withdraw from</EmptyTitle>
            <EmptyDescription>Create a Unified Wallet, then receive USDC into it.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <CreateWalletButton data={data} onCreated={onWallet} />
          </EmptyContent>
        </Empty>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Withdraw"
        actions={
          wallets.length > 1 ? (
            <WalletFilter
              wallets={wallets}
              value={selected.index}
              includeAll={false}
              onChange={(next) => next !== undefined && onWallet(next)}
            />
          ) : (
            <p className="text-sm [overflow-wrap:anywhere]">
              <span className="text-muted-foreground">From </span>
              {selected.name}
            </p>
          )
        }
      />
      <Suspense
        fallback={
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <Skeleton className="h-96 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        }
      >
        <Refreshing balances={balances} refresh={refresh}>
          {(shown) => <Body key={selected.index} wallet={selected} shown={shown} />}
        </Refreshing>
      </Suspense>
    </div>
  );
}
