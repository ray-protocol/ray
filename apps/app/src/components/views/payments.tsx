import { combinePayments } from "@rayprotocol/core/activity";
import { isEvmChainName, rayChain } from "@rayprotocol/core/chains";
import type { RayChainName } from "@rayprotocol/core/chains";
import type { UsdcAmount } from "@rayprotocol/core/usdc";
import type { UnifiedWallet } from "@rayprotocol/core/owners";
import { useRouter } from "@tanstack/react-router";
import { Suspense } from "react";
import type { ReactNode } from "react";
import { UsdcIcon } from "@/components/brand/marks";
import { REFRESH_SECONDS } from "@/components/chain-balances";
import { ChainFilter, WalletFilter } from "@/components/filters";
import { LoadFailed } from "@/components/load-failed";
import { PageHeader } from "@/components/page-header";
import { nextRefreshMs, paymentNotices } from "@/components/payments/notices";
import { PaymentsLoading, PaymentsTable } from "@/components/payments/payments-table";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { useRefreshed } from "@/lib/use-refreshed";
import type { Refreshed } from "@/lib/use-refreshed";
import type { OwnerData } from "@/lib/use-owner-data";
import { formatUsdc, formatUsdcTile } from "@/lib/usdc";
import type { Wire } from "@/lib/wire";
import type { OwnerActivity } from "@/server/activity";
import { plural } from "@/lib/format";
import { CreateWalletButton } from "@/components/wallet-name-dialog";

type Shown = Refreshed<Wire<OwnerActivity>> | undefined;

type PaymentsViewProps = {
  readonly data: OwnerData;
  readonly wallet: number | undefined;
  readonly chain: RayChainName | undefined;
  readonly onFilter: (filter: {
    readonly wallet: number | undefined;
    readonly chain: RayChainName | undefined;
  }) => void;
  readonly activity: Promise<Wire<OwnerActivity>>;
  readonly refresh: () => Promise<Wire<OwnerActivity> | undefined>;
};

const STELLAR_NOTICE = "Stellar payments show here when Ray’s Facilitator settles them.";

const noMatch = (wallet: UnifiedWallet | undefined, chain: RayChainName | undefined): string => {
  const where = chain === undefined ? "" : ` on ${rayChain(chain).name}`;
  return wallet === undefined
    ? `No Unified Wallet has payments${where}.`
    : `“${wallet.name}” has no payments${where}.`;
};

function Refreshing({
  activity,
  refresh,
  children,
}: {
  readonly activity: Promise<Wire<OwnerActivity>>;
  readonly refresh: () => Promise<Wire<OwnerActivity> | undefined>;
  readonly children: (shown: Shown) => ReactNode;
}) {
  return children(
    useRefreshed(activity, refresh, (loaded) =>
      loaded.ok
        ? nextRefreshMs(loaded.value.wallets.map((each) => each.activity))
        : REFRESH_SECONDS * 1000,
    ),
  );
}

function Summary({ total, count }: { readonly total: UsdcAmount; readonly count: number }) {
  return (
    <p
      className="inline-flex items-center gap-1.5 text-sm text-muted-foreground"
      aria-live="polite"
    >
      <UsdcIcon />
      <span
        className="font-medium text-foreground tabular-nums"
        title={`${formatUsdc(total)} USDC`}
      >
        {formatUsdcTile(total)}&nbsp;USDC
      </span>
      from {plural(count, { one: "payment", other: "payments" })}
    </p>
  );
}

function Results({
  wallets: named,
  shown,
  wallet,
  chain,
  onClear,
}: {
  readonly wallets: ReadonlyArray<UnifiedWallet>;
  readonly shown: Shown;
  readonly wallet: number | undefined;
  readonly chain: RayChainName | undefined;
  readonly onClear: () => void;
}) {
  const router = useRouter();
  if (shown === undefined) {
    return <PaymentsLoading showWallet />;
  }
  if (!shown.value.ok) {
    return (
      <LoadFailed
        what="payments"
        message={shown.value.message}
        onRetry={() => void router.invalidate()}
      />
    );
  }
  const wallets = shown.value.value.wallets;
  const combined = combinePayments(
    wallets.map((each) => ({ index: each.index, payments: each.activity.payments })),
    { wallet, chain },
  );
  const notices = [
    ...(chain !== undefined && !isEvmChainName(chain) ? [STELLAR_NOTICE] : []),
    ...paymentNotices(
      wallets.map((each) => each.activity),
      shown.failed,
    ),
  ];
  const filtered = wallet !== undefined || chain !== undefined;
  return (
    <div className="flex flex-col gap-3">
      {combined.payments.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>{filtered ? "No payments match" : "No payments yet"}</EmptyTitle>
            <EmptyDescription>
              {filtered
                ? noMatch(
                    named.find((each) => each.index === wallet),
                    chain,
                  )
                : "Put a Wallet ID in your x402 server, or send USDC to a Receiving address."}
            </EmptyDescription>
          </EmptyHeader>
          {filtered ? (
            <EmptyContent>
              <Button variant="outline" onClick={onClear}>
                Show all payments
              </Button>
            </EmptyContent>
          ) : null}
        </Empty>
      ) : (
        <>
          <Summary total={combined.total} count={combined.count} />
          <PaymentsTable
            payments={combined.payments}
            wallets={wallet === undefined ? named : undefined}
          />
        </>
      )}
      {notices.length === 0 ? null : (
        <p role="status" className="text-xs text-muted-foreground">
          {notices.join(" ")}
        </p>
      )}
    </div>
  );
}

export function Payments({ data, wallet, chain, onFilter, activity, refresh }: PaymentsViewProps) {
  const wallets = data.wallets.items;
  if (wallets.length === 0) {
    return (
      <div className="flex flex-col gap-8">
        <PageHeader title="Payments" />
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>No Unified Wallets yet</EmptyTitle>
            <EmptyDescription>Create a Unified Wallet to get a Receiving address.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <CreateWalletButton data={data} onCreated={() => undefined} />
          </EmptyContent>
        </Empty>
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Payments" />
      <section aria-label="Payment list" className="flex flex-col gap-4">
        <div role="group" aria-label="Filter payments" className="flex flex-col gap-2 sm:flex-row">
          <WalletFilter
            wallets={wallets}
            value={wallet}
            includeAll
            onChange={(next) => onFilter({ wallet: next, chain })}
          />
          <ChainFilter value={chain} onChange={(next) => onFilter({ wallet, chain: next })} />
        </div>
        <Suspense fallback={<Skeleton className="h-48 w-full" />}>
          <Refreshing activity={activity} refresh={refresh}>
            {(shown) => (
              <Results
                wallets={wallets}
                shown={shown}
                wallet={wallet}
                chain={chain}
                onClear={() => onFilter({ wallet: undefined, chain: undefined })}
              />
            )}
          </Refreshing>
        </Suspense>
      </section>
    </div>
  );
}
