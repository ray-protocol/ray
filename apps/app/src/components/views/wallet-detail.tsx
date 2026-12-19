import type { ChainActivity, ReceivedPayment, WalletActivity } from "@rayprotocol/core/activity";
import { evmTestnet } from "@rayprotocol/core/chains";
import type { UnifiedWallet } from "@rayprotocol/core/owners";
import { Link, useRouter } from "@tanstack/react-router";
import { ArrowUpRightIcon } from "lucide-react";
import { Suspense } from "react";
import type { ReactNode } from "react";
import { ChainBalances } from "@/components/chain-balances";
import { CodeBlock } from "@/components/code-block";
import { Copyable } from "@/components/copyable";
import { LoadFailed } from "@/components/load-failed";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { integrationSnippet } from "@/lib/snippet";
import { useRefreshed } from "@/lib/use-refreshed";
import type { OwnerData } from "@/lib/use-owner-data";
import { formatUsdc, sumUnits } from "@/lib/usdc";
import type { Wire } from "@/lib/wire";

const INSTALL = "pnpm add @rayprotocol/x402 @x402/core @x402/evm @x402/hono hono";

const REFRESH_MS = 15_000;

const CATCH_UP_MS = 2000;

const PAID = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

const short = (hex: string) => `${hex.slice(0, 6)}…${hex.slice(-4)}`;

export type LoadedActivity = Wire<WalletActivity>;

type WalletDetailProps = {
  readonly index: number;
  readonly data: OwnerData;
  readonly activity: Promise<LoadedActivity>;
  readonly refresh: () => Promise<LoadedActivity | undefined>;
};

const isBehind = (chain: ChainActivity) => chain.status === "read" && !chain.caughtUp;

const nextRefreshMs = (loaded: LoadedActivity) =>
  loaded.ok && loaded.value.chains.some(isBehind) ? CATCH_UP_MS : REFRESH_MS;

const chainNames = (chains: ReadonlyArray<ChainActivity>) =>
  new Intl.ListFormat("en-US", { type: "conjunction" }).format(
    chains.map((chain) => evmTestnet(chain.chain).name),
  );

function Live({
  activity,
  refresh,
  children,
}: {
  readonly activity: Promise<LoadedActivity>;
  readonly refresh: () => Promise<LoadedActivity | undefined>;
  readonly children: (loaded: LoadedActivity) => ReactNode;
}) {
  return children(useRefreshed(activity, refresh, nextRefreshMs));
}

function Balance({
  wallet,
  loaded,
}: {
  readonly wallet: UnifiedWallet;
  readonly loaded: LoadedActivity | undefined;
}) {
  const chains = loaded?.ok === true ? loaded.value.chains : undefined;
  const unread = chains?.filter((chain) => chain.status === "unread") ?? [];
  const read = chains?.flatMap((chain) => (chain.status === "read" ? [chain.balance] : [])) ?? [];
  const total = read.length > 0 ? formatUsdc(sumUnits(read)) : "—";
  const partial = unread.length > 0 && read.length > 0;
  return (
    <Card>
      <CardHeader>
        <CardDescription className="truncate">
          {partial ? `USDC balance without ${chainNames(unread)}` : "USDC balance"}
        </CardDescription>
        <CardTitle className="flex min-h-8 min-w-0 items-center font-mono text-2xl tabular-nums [overflow-wrap:anywhere]">
          {loaded === undefined ? <Skeleton className="h-6 w-24" /> : total}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ChainBalances
          chains={loaded === undefined ? undefined : (chains ?? [])}
          explorerFor={wallet.receivingAddress}
          className="text-sm"
        />
      </CardContent>
    </Card>
  );
}

function TransactionLink({ payment }: { readonly payment: ReceivedPayment }) {
  const chain = evmTestnet(payment.chain);
  return (
    <a
      href={payment.explorer}
      target="_blank"
      rel="noreferrer"
      title={payment.transactionHash}
      className="group inline-flex min-h-8 items-center gap-1.5 font-mono text-[13px] underline-offset-4 hover:underline"
    >
      {short(payment.transactionHash)}
      <ArrowUpRightIcon
        aria-hidden="true"
        className="size-3.5 shrink-0 text-muted-foreground transition-colors duration-150 group-hover:text-foreground"
      />
      <span className="sr-only">, opens the {chain.name} block explorer</span>
    </a>
  );
}

function PaymentRow({ payment }: { readonly payment: ReceivedPayment }) {
  const chain = evmTestnet(payment.chain);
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
        <span className="block sm:hidden">{chain.name}</span>
        <code className="block font-mono text-[13px] sm:hidden" title={payment.payer}>
          {short(payment.payer)}
        </code>
      </TableCell>
      <TableCell className="hidden sm:table-cell">{chain.name}</TableCell>
      <TableCell className="hidden sm:table-cell">
        <code className="font-mono text-[13px]" title={payment.payer}>
          {short(payment.payer)}
        </code>
      </TableCell>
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
    <div className="overflow-x-auto border">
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

function PaymentHeader() {
  return (
    <TableHeader>
      <TableRow>
        <TableHead className="pl-4">Paid</TableHead>
        <TableHead className="hidden sm:table-cell">Chain</TableHead>
        <TableHead className="hidden sm:table-cell">Payer</TableHead>
        <TableHead className="pr-4 text-right sm:pr-2">USDC</TableHead>
        <TableHead className="hidden pr-4 sm:table-cell">Transaction</TableHead>
      </TableRow>
    </TableHeader>
  );
}

function PaymentsLoading() {
  return (
    <div className="overflow-x-auto border" aria-hidden="true">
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

function Payments({ loaded }: { readonly loaded: LoadedActivity | undefined }) {
  const router = useRouter();
  if (loaded === undefined) {
    return <PaymentsLoading />;
  }
  if (!loaded.ok) {
    return (
      <LoadFailed
        what="payments"
        message={loaded.message}
        onRetry={() => void router.invalidate()}
      />
    );
  }
  const { payments, chains, more } = loaded.value;
  const behind = chains.filter(isBehind);
  return (
    <div className="flex flex-col gap-3">
      {payments.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>No payments yet</EmptyTitle>
            <EmptyDescription>
              Add the code below to your x402 server, or send USDC to the Receiving address on any
              of the three chains.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <PaymentTable payments={payments} />
      )}
      {more ? (
        <p className="text-xs text-muted-foreground">
          Ray shows the {payments.length} newest payments.
        </p>
      ) : null}
      {behind.length > 0 ? (
        <p role="status" className="text-xs text-muted-foreground">
          Ray is still reading earlier blocks on {chainNames(behind)}, so older payments may be
          missing.
        </p>
      ) : null}
    </div>
  );
}

function ActivityLayout({
  wallet,
  loaded,
}: {
  readonly wallet: UnifiedWallet;
  readonly loaded: LoadedActivity | undefined;
}) {
  return (
    <>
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
        <Balance wallet={wallet} loaded={loaded} />
      </div>
      <section aria-labelledby="payments-title" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <h2 id="payments-title" className="text-lg">
            Payments
          </h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Every USDC transfer into the Receiving address, whatever facilitator settled it.
          </p>
        </div>
        <Payments loaded={loaded} />
      </section>
    </>
  );
}

function Detail({
  wallet,
  hasApiKey,
  activity,
  refresh,
}: {
  readonly wallet: UnifiedWallet;
  readonly hasApiKey: boolean;
  readonly activity: Promise<LoadedActivity>;
  readonly refresh: () => Promise<LoadedActivity | undefined>;
}) {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={`Unified Wallet ${wallet.index}`}
        description="Share the Receiving address with Buyers, and put the Wallet ID in your server. Only your Stellar wallet can withdraw what arrives."
      />
      <Suspense fallback={<ActivityLayout wallet={wallet} loaded={undefined} />}>
        <Live activity={activity} refresh={refresh}>
          {(loaded) => <ActivityLayout wallet={wallet} loaded={loaded} />}
        </Live>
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

export function WalletDetail({ index, data, activity, refresh }: WalletDetailProps) {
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
    />
  );
}
