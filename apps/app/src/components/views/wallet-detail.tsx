import type { WalletActivity } from "@rayprotocol/core/activity";
import { rayChain } from "@rayprotocol/core/chains";
import type { UnifiedWallet } from "@rayprotocol/core/owners";
import { Link, useRouter } from "@tanstack/react-router";
import { Suspense } from "react";
import type { ReactNode } from "react";
import { ChainBalances, REFRESH_SECONDS, unreadNotice } from "@/components/chain-balances";
import { PaymentScene } from "@/components/brand/illustrations";
import { CodeBlock } from "@/components/code-block";
import { Copyable } from "@/components/copyable";
import { LoadFailed } from "@/components/load-failed";
import { PageHeader } from "@/components/page-header";
import { nextRefreshMs, paymentNotices } from "@/components/payments/notices";
import { PaymentsLoading, PaymentsTable } from "@/components/payments/payments-table";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { RenameWalletButton } from "@/components/wallet-name-dialog";
import { integrationSnippet } from "@/lib/snippet";
import { useRefreshed } from "@/lib/use-refreshed";
import type { Refreshed } from "@/lib/use-refreshed";
import type { OwnerData } from "@/lib/use-owner-data";
import { formatUsdc } from "@/lib/usdc";
import type { Wire } from "@/lib/wire";
import { formatList } from "@/lib/format";

const INSTALL = "pnpm add @rayprotocol/x402 @x402/core @x402/evm @x402/hono @x402/stellar hono";

type Shown = Refreshed<Wire<WalletActivity>> | undefined;

type WalletDetailProps = {
  readonly index: number;
  readonly data: OwnerData;
  readonly activity: Promise<Wire<WalletActivity>>;
  readonly refresh: () => Promise<Wire<WalletActivity> | undefined>;
};

function RefreshedActivity({
  activity,
  refresh,
  children,
}: {
  readonly activity: Promise<Wire<WalletActivity>>;
  readonly refresh: () => Promise<Wire<WalletActivity> | undefined>;
  readonly children: (shown: Shown) => ReactNode;
}) {
  return children(
    useRefreshed(activity, refresh, (loaded) =>
      loaded.ok ? nextRefreshMs([loaded.value]) : REFRESH_SECONDS * 1000,
    ),
  );
}

function Balance({ wallet, shown }: { readonly wallet: UnifiedWallet; readonly shown: Shown }) {
  const activity = shown?.value.ok === true ? shown.value.value : undefined;
  const balances = activity?.chains.map((chain) => chain.balance);
  const read = balances?.filter((balance) => balance.status === "read") ?? [];
  const unread = balances?.filter((balance) => balance.status === "unread") ?? [];
  const notice = balances === undefined ? undefined : unreadNotice(balances);
  return (
    <Card>
      <CardHeader>
        <CardDescription className="truncate text-[15px] font-medium text-foreground">
          {read.length > 0 && unread.length > 0
            ? `Balance, excluding ${formatList(unread.map((balance) => rayChain(balance.chain).name))}`
            : "Balance"}
        </CardDescription>
        <CardTitle className="flex min-h-9 min-w-0 items-center text-[28px]/9 font-medium tracking-tight tabular-nums [overflow-wrap:anywhere]">
          {shown === undefined ? (
            <Skeleton className="h-6 w-24" />
          ) : activity !== undefined && read.length > 0 ? (
            <>
              {formatUsdc(activity.total)}
              <span className="ml-1.5 text-[13px] font-normal text-muted-foreground">USDC</span>
            </>
          ) : (
            <span className="text-muted-foreground">
              <span aria-hidden="true">—</span>
              <span className="sr-only">Ray couldn’t read the balance</span>
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ChainBalances
          balances={shown === undefined ? undefined : (balances ?? [])}
          explorerFor={wallet}
          className="text-[13px]"
        />
        {notice === undefined ? null : (
          <p role="status" className="text-xs text-muted-foreground">
            {notice}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function Payments({ shown, walletIndex }: { readonly shown: Shown; readonly walletIndex: number }) {
  const router = useRouter();
  if (shown === undefined) {
    return <PaymentsLoading showWallet={false} />;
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
  const { payments } = shown.value.value;
  const notices = paymentNotices([shown.value.value], shown.failed);
  return (
    <div className="flex flex-col gap-3">
      {payments.length === 0 ? (
        <Empty className="ring-1 ring-border">
          <div className="h-28 w-full max-w-xs">
            <PaymentScene />
          </div>
          <EmptyHeader>
            <EmptyTitle>No payments yet</EmptyTitle>
            <EmptyDescription>
              Put this Wallet ID in your x402 server, or send USDC to one of its Receiving
              addresses.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <PaymentsTable payments={payments.map((payment) => ({ ...payment, walletIndex }))} />
      )}
      {notices.length === 0 ? null : (
        <p role="status" className="text-xs text-muted-foreground">
          {notices.join(" ")}
        </p>
      )}
    </div>
  );
}

function ActivityLayout({
  data,
  wallet,
  shown,
}: {
  readonly data: OwnerData;
  readonly wallet: UnifiedWallet;
  readonly shown: Shown;
}) {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={wallet.name}
        actions={
          <div className="flex flex-wrap gap-2">
            <RenameWalletButton data={data} wallet={wallet} />
            <Button
              render={<Link to="/withdraw" search={{ wallet: wallet.index }} />}
              disabled={shown === undefined}
            >
              Withdraw
            </Button>
          </div>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
        <Balance wallet={wallet} shown={shown} />
        <Card>
          <CardContent className="flex flex-col gap-5">
            <Copyable label="Wallet ID" value={wallet.walletId} />
            <Copyable label="EVM Receiving address" value={wallet.receivingAddress} />
            <Copyable label="Stellar Receiving address" value={wallet.stellarReceivingAddress} />
          </CardContent>
        </Card>
      </div>
      <section aria-labelledby="payments-title" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5">
          <h2 id="payments-title" className="text-[15px]">
            Payments
          </h2>
          {shown?.value.ok === true && shown.value.value.more ? (
            <Button
              variant="ghost"
              size="sm"
              render={<Link to="/payments" search={{ wallet: wallet.index }} />}
            >
              See all payments
            </Button>
          ) : null}
        </div>
        <Payments shown={shown} walletIndex={wallet.index} />
      </section>
    </div>
  );
}

function Detail({
  data,
  wallet,
  hasApiKey,
  activity,
  refresh,
}: {
  readonly data: OwnerData;
  readonly wallet: UnifiedWallet;
  readonly hasApiKey: boolean;
  readonly activity: Promise<Wire<WalletActivity>>;
  readonly refresh: () => Promise<Wire<WalletActivity> | undefined>;
}) {
  return (
    <div className="flex flex-col gap-10">
      <Suspense fallback={<ActivityLayout data={data} wallet={wallet} shown={undefined} />}>
        <RefreshedActivity activity={activity} refresh={refresh}>
          {(shown) => <ActivityLayout data={data} wallet={wallet} shown={shown} />}
        </RefreshedActivity>
      </Suspense>
      <section aria-labelledby="code-title" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <h2 id="code-title" className="text-[15px]">
            Code for your x402 server
          </h2>
          <p className="max-w-2xl text-[13px] text-muted-foreground">
            Put your API key in <code className="font-mono">RAY_API_KEY</code>.
          </p>
        </div>
        {hasApiKey ? null : (
          <Alert>
            <AlertTitle>You have no API key yet</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-2">
              <Button size="sm" variant="outline" render={<Link to="/api-keys" />}>
                Create an API key
              </Button>
            </AlertDescription>
          </Alert>
        )}
        <CodeBlock
          file="terminal"
          code={INSTALL}
          language="shell"
          numbered={false}
          copyLabel="Copy the install command"
        />
        <CodeBlock
          file="server.ts"
          code={integrationSnippet(wallet.walletId)}
          emphasis={wallet.walletId}
        />
      </section>
    </div>
  );
}

export function WalletDetail({ index, data, activity, refresh }: WalletDetailProps) {
  const { wallets, apiKeys } = data;
  const wallet = wallets.items.find((item) => item.index === index);
  if (wallet === undefined) {
    return (
      <PageHeader
        title="No such Unified Wallet"
        description="This link is for a Unified Wallet that you don’t have. Pick one from your Unified Wallets."
        actions={
          <Button variant="outline" render={<Link to="/wallets" />}>
            See your Unified Wallets
          </Button>
        }
      />
    );
  }
  return (
    <Detail
      key={wallet.index}
      data={data}
      wallet={wallet}
      hasApiKey={apiKeys.items.length > 0}
      activity={activity}
      refresh={refresh}
    />
  );
}
