import type { ChainActivity, ReceivedPayment, WalletActivity } from "@rayprotocol/core/activity";
import { evmTestnet } from "@rayprotocol/core/chains";
import type { UnifiedWallet } from "@rayprotocol/core/owners";
import { Link, useRouter } from "@tanstack/react-router";
import { useDashboard } from "@/components/shell/dashboard-context";
import { Suspense, useState } from "react";
import type { ReactNode } from "react";
import { ChainName, UsdcIcon } from "@/components/brand/marks";
import { ChainBalances, REFRESH_SECONDS, unreadNotice } from "@/components/chain-balances";
import { CodeBlock } from "@/components/code-block";
import { Copyable } from "@/components/copyable";
import { LoadFailed } from "@/components/load-failed";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { WithdrawSheet } from "@/components/withdraw/withdraw-sheet";
import { Withdrawals } from "@/components/withdraw/withdrawals";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { integrationSnippet } from "@/lib/snippet";
import { inProgress, useWithdrawals } from "@/lib/use-withdrawals";
import type { Withdrawals as WithdrawalsState } from "@/lib/use-withdrawals";
import { parseWalletTab } from "@/lib/wallet-tab";
import type { WalletTab } from "@/lib/wallet-tab";
import { useRefreshed } from "@/lib/use-refreshed";
import type { Refreshed } from "@/lib/use-refreshed";
import type { OwnerData } from "@/lib/use-owner-data";
import { formatUsdc } from "@/lib/usdc";
import type { Wire } from "@/lib/wire";

const INSTALL = "pnpm add @rayprotocol/x402 @x402/core @x402/evm @x402/hono hono";

const CATCH_UP_MS = 2000;

const PAID = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

const NAMES = new Intl.ListFormat("en-US", { type: "conjunction" });

const short = (hex: string) => `${hex.slice(0, 6)}…${hex.slice(-4)}`;

type Shown = Refreshed<Wire<WalletActivity>> | undefined;

type WalletDetailProps = {
  readonly index: number;
  readonly tab: WalletTab;
  readonly onTab: (tab: WalletTab) => void;
  readonly data: OwnerData;
  readonly activity: Promise<Wire<WalletActivity>>;
  readonly refresh: () => Promise<Wire<WalletActivity> | undefined>;
};

const namesWhere = (chains: ReadonlyArray<ChainActivity>, scan: ChainActivity["scan"]) =>
  NAMES.format(
    chains.flatMap((chain) => (chain.scan === scan ? [evmTestnet(chain.balance.chain).name] : [])),
  );

const nextRefreshMs = (loaded: Wire<WalletActivity>) =>
  loaded.ok && loaded.value.chains.some((chain) => chain.scan === "behind")
    ? CATCH_UP_MS
    : REFRESH_SECONDS * 1000;

function RefreshedActivity({
  activity,
  refresh,
  children,
}: {
  readonly activity: Promise<Wire<WalletActivity>>;
  readonly refresh: () => Promise<Wire<WalletActivity> | undefined>;
  readonly children: (shown: Shown) => ReactNode;
}) {
  return children(useRefreshed(activity, refresh, nextRefreshMs));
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
        <CardDescription className="flex items-center gap-1.5 truncate">
          <UsdcIcon />
          <span className="truncate">
            {read.length > 0 && unread.length > 0
              ? `USDC balance without ${NAMES.format(unread.map((balance) => evmTestnet(balance.chain).name))}`
              : "USDC balance"}
          </span>
        </CardDescription>
        <CardTitle className="flex min-h-8 min-w-0 items-center font-mono text-2xl tabular-nums [overflow-wrap:anywhere]">
          {shown === undefined ? (
            <Skeleton className="h-6 w-24" />
          ) : activity !== undefined && read.length > 0 ? (
            formatUsdc(activity.total)
          ) : (
            "—"
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <ChainBalances
          balances={shown === undefined ? undefined : (balances ?? [])}
          explorerFor={wallet.receivingAddress}
          className="text-sm"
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

function TransactionLink({ payment }: { readonly payment: ReceivedPayment }) {
  return (
    <a
      href={payment.explorer}
      target="_blank"
      rel="noreferrer"
      title={payment.transactionHash}
      className="inline-flex min-h-8 items-center font-mono text-[13px] underline decoration-muted-foreground/50 underline-offset-4 transition-colors duration-150 hover:decoration-foreground"
    >
      {short(payment.transactionHash)}
      <span className="sr-only">, opens the {evmTestnet(payment.chain).name} block explorer</span>
    </a>
  );
}

function PaymentHeader() {
  return (
    <TableHeader>
      <TableRow>
        <TableHead className="pl-4">Time</TableHead>
        <TableHead className="hidden sm:table-cell">Chain</TableHead>
        <TableHead className="hidden sm:table-cell">From</TableHead>
        <TableHead className="pr-4 text-right sm:pr-2">USDC</TableHead>
        <TableHead className="hidden pr-4 sm:table-cell">Transaction</TableHead>
      </TableRow>
    </TableHeader>
  );
}

function PaymentRow({ payment }: { readonly payment: ReceivedPayment }) {
  const sender = (
    <code className="font-mono text-[13px]" title={payment.sender}>
      {short(payment.sender)}
    </code>
  );
  return (
    <TableRow>
      <TableCell className="pl-4 whitespace-normal sm:whitespace-nowrap">
        <time
          dateTime={new Date(payment.paidAt).toISOString()}
          suppressHydrationWarning
          className="block text-muted-foreground tabular-nums"
        >
          {PAID.format(payment.paidAt)}
        </time>
        <ChainName chain={payment.chain} className="flex sm:hidden" />
        <span className="block sm:hidden">{sender}</span>
      </TableCell>
      <TableCell className="hidden sm:table-cell">
        <ChainName chain={payment.chain} />
      </TableCell>
      <TableCell className="hidden sm:table-cell">{sender}</TableCell>
      <TableCell className="pr-4 text-right whitespace-normal sm:pr-2 sm:whitespace-nowrap">
        <span className="block font-mono text-[13px] tabular-nums [overflow-wrap:anywhere]">
          {formatUsdc(payment.amount)}
        </span>
        <span className="flex justify-end sm:hidden">
          <TransactionLink payment={payment} />
        </span>
      </TableCell>
      <TableCell className="hidden pr-4 sm:table-cell">
        <TransactionLink payment={payment} />
      </TableCell>
    </TableRow>
  );
}

function PaymentTable({ payments }: { readonly payments: ReadonlyArray<ReceivedPayment> }) {
  return (
    <div className="border">
      <Table>
        <PaymentHeader />
        <TableBody>
          {payments.map((payment) => (
            <PaymentRow
              key={`${payment.chain}-${payment.transactionHash}-${payment.logIndex}`}
              payment={payment}
            />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function PaymentsLoading() {
  return (
    <div className="border" aria-hidden="true">
      <Table>
        <PaymentHeader />
        <TableBody>
          {[0, 1, 2].map((row) => (
            <TableRow key={row}>
              <TableCell className="pl-4">
                <Skeleton className="h-4 w-32" />
              </TableCell>
              <TableCell className="hidden sm:table-cell">
                <Skeleton className="h-4 w-24" />
              </TableCell>
              <TableCell className="hidden sm:table-cell">
                <Skeleton className="h-4 w-24" />
              </TableCell>
              <TableCell className="pr-4 sm:pr-2">
                <Skeleton className="ml-auto h-4 w-10" />
              </TableCell>
              <TableCell className="hidden pr-4 sm:table-cell">
                <div className="flex min-h-8 items-center">
                  <Skeleton className="h-4 w-24" />
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function paymentNotices(activity: WalletActivity, refreshFailed: boolean): ReadonlyArray<string> {
  const { chains, payments, more } = activity;
  const failed = namesWhere(chains, "failed");
  const behind = namesWhere(chains, "behind");
  return [
    more ? `Ray shows the ${payments.length} newest payments.` : "",
    behind === ""
      ? ""
      : `Ray is still reading earlier blocks on ${behind}, so older payments may be missing.`,
    failed === ""
      ? ""
      : `Ray couldn’t read the latest blocks on ${failed}. It tries again in ${REFRESH_SECONDS} seconds.`,
    refreshFailed
      ? `Ray couldn’t refresh this page. It tries again in ${REFRESH_SECONDS} seconds.`
      : "",
  ].filter((notice) => notice !== "");
}

function Payments({ shown }: { readonly shown: Shown }) {
  const router = useRouter();
  if (shown === undefined) {
    return <PaymentsLoading />;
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
  const notices = paymentNotices(shown.value.value, shown.failed);
  return (
    <div className="flex flex-col gap-3">
      {payments.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>No payments yet</EmptyTitle>
            <EmptyDescription>
              Put this Wallet ID in your x402 server, or send USDC to the Receiving address on any
              of the three chains.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <PaymentTable payments={payments} />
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
  wallet,
  shown,
  withdrawals,
  tab,
  onTab,
  onSubmitted,
}: {
  readonly wallet: UnifiedWallet;
  readonly shown: Shown;
  readonly withdrawals: WithdrawalsState;
  readonly tab: WalletTab;
  readonly onTab: (tab: WalletTab) => void;
  readonly onSubmitted: () => void;
}) {
  const running = inProgress(withdrawals);
  const { owner } = useDashboard();
  const activity = shown?.value.ok === true ? shown.value.value : undefined;
  return (
    <>
      <PageHeader
        title={`Unified Wallet ${wallet.index}`}
        description="Share the Receiving address with Buyers, and put the Wallet ID in your server. Only your Stellar wallet can withdraw what arrives."
        actions={
          <WithdrawSheet
            owner={owner}
            index={wallet.index}
            balances={activity?.chains.map((chain) => chain.balance)}
            onSubmitted={onSubmitted}
          />
        }
      />
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Wallet ID and Receiving address</CardTitle>
            <CardDescription>
              Both come from your G… address and the number {wallet.index}. They never change.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Copyable label="Wallet ID" value={wallet.walletId} />
            <Copyable label="Receiving address" value={wallet.receivingAddress} />
          </CardContent>
        </Card>
        <Balance wallet={wallet} shown={shown} />
      </div>
      <Tabs value={tab} onValueChange={(next) => onTab(parseWalletTab(next))}>
        <TabsList variant="line" className="h-10 w-full justify-start border-b p-0">
          <TabsTrigger value="payments" className="h-10 flex-none px-3 text-sm">
            Payments
          </TabsTrigger>
          <TabsTrigger value="withdrawals" className="h-10 flex-none px-3 text-sm">
            Withdrawals
            {running === 0 ? null : (
              <>
                <Spinner />
                <span className="sr-only">{running} in progress</span>
              </>
            )}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="payments" className="flex flex-col gap-4 pt-4 text-sm">
          <p className="max-w-2xl text-muted-foreground">
            USDC transfers into the Receiving address, from any facilitator or wallet.
          </p>
          <Payments shown={shown} />
        </TabsContent>
        <TabsContent value="withdrawals" className="flex flex-col gap-4 pt-4 text-sm">
          <p className="max-w-2xl text-muted-foreground">
            USDC that left the Receiving address for Stellar, with each chain’s part.
          </p>
          <Withdrawals withdrawals={withdrawals} />
        </TabsContent>
      </Tabs>
    </>
  );
}

function Detail({
  wallet,
  hasApiKey,
  activity,
  refresh,
  tab,
  onTab,
}: {
  readonly wallet: UnifiedWallet;
  readonly hasApiKey: boolean;
  readonly activity: Promise<Wire<WalletActivity>>;
  readonly refresh: () => Promise<Wire<WalletActivity> | undefined>;
  readonly tab: WalletTab;
  readonly onTab: (tab: WalletTab) => void;
}) {
  const { owner } = useDashboard();
  const [refreshKey, setRefreshKey] = useState(0);
  const withdrawals = useWithdrawals(owner, wallet.index, refreshKey);
  const submitted = () => {
    setRefreshKey((key) => key + 1);
    onTab("withdrawals");
  };
  return (
    <div className="flex flex-col gap-8">
      <Suspense
        fallback={
          <ActivityLayout
            wallet={wallet}
            shown={undefined}
            withdrawals={withdrawals}
            tab={tab}
            onTab={onTab}
            onSubmitted={submitted}
          />
        }
      >
        <RefreshedActivity activity={activity} refresh={refresh}>
          {(shown) => (
            <ActivityLayout
              wallet={wallet}
              shown={shown}
              withdrawals={withdrawals}
              tab={tab}
              onTab={onTab}
              onSubmitted={submitted}
            />
          )}
        </RefreshedActivity>
      </Suspense>
      <section aria-labelledby="code-title" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <h2 id="code-title" className="text-lg">
            Code for your x402 server
          </h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            A stock <code className="font-mono">@x402/hono</code> server with this Wallet ID. Put
            your API key in <code className="font-mono">RAY_API_KEY</code>.
          </p>
        </div>
        {hasApiKey ? null : (
          <Alert>
            <AlertTitle>You have no API key yet</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-2">
              <span>The code needs one for Ray’s Facilitator.</span>
              <Button size="sm" variant="outline" render={<Link to="/api-keys" />}>
                Create an API key
              </Button>
            </AlertDescription>
          </Alert>
        )}
        <CodeBlock file="terminal" code={INSTALL} numbered={false} />
        <CodeBlock
          file="server.ts"
          code={integrationSnippet(wallet.walletId)}
          emphasis={wallet.walletId}
        />
      </section>
    </div>
  );
}

export function WalletDetail({ index, tab, onTab, data, activity, refresh }: WalletDetailProps) {
  const { wallets, apiKeys } = data;
  const wallet = wallets.items.find((item) => item.index === index);
  if (wallet === undefined) {
    return (
      <PageHeader
        title={`No Unified Wallet ${index}`}
        description="You haven’t created it yet."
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
      wallet={wallet}
      hasApiKey={apiKeys.items.length > 0}
      activity={activity}
      refresh={refresh}
      tab={tab}
      onTab={onTab}
    />
  );
}
