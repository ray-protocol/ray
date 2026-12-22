import { Link } from "@tanstack/react-router";
import { CheckIcon } from "lucide-react";
import { Suspense, use } from "react";
import type { ReactNode } from "react";
import { combinePayments } from "@rayprotocol/core/activity";
import type { UsdcAmount } from "@rayprotocol/core/usdc";
import { Skeleton } from "@/components/ui/skeleton";
import { formatUsdc, formatUsdcTile } from "@/lib/usdc";
import type { Wire } from "@/lib/wire";
import type { OwnerActivity } from "@/server/activity";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CreateWalletButton } from "@/components/wallet-name-dialog";
import { RAY_CHAINS, rayChain } from "@rayprotocol/core/chains";
import type { PaymentWithWallet } from "@rayprotocol/core/activity";
import type { UnifiedWallet } from "@rayprotocol/core/owners";
import { usdcOn } from "@rayprotocol/core/usdc";
import { ChainName } from "@/components/brand/marks";
import { exactDateTime, formatWhen, plural } from "@/lib/format";
import type { OwnerData } from "@/lib/use-owner-data";
import { cn } from "@/lib/utils";

type OverviewProps = {
  readonly data: OwnerData;
  readonly activity: Promise<Wire<OwnerActivity>>;
  readonly onWalletCreated: (index: number) => void;
};

type Step = {
  readonly title: string;
  readonly done: boolean;
  readonly action?: ReactNode;
  readonly result?: ReactNode;
};

function StepRow({ step, number }: { readonly step: Step; readonly number: number }) {
  return (
    <li className="flex items-center gap-4 py-4 first:pt-0 last:pb-0">
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center border text-xs tabular-nums",
          step.done ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground",
        )}
        aria-hidden="true"
      >
        {step.done ? <CheckIcon className="size-3.5" /> : number}
      </span>
      <span
        className={cn(
          "min-w-0 flex-1 text-sm",
          step.done ? "text-muted-foreground" : "font-medium",
        )}
      >
        {step.title}
        {step.done ? <span className="sr-only">, done</span> : null}
      </span>
      {step.done && step.result !== undefined ? (
        <span className="-mr-2.5 shrink-0">{step.result}</span>
      ) : step.done ? null : (
        step.action
      )}
    </li>
  );
}

type Received = {
  readonly total: UsdcAmount;
  readonly count: number;
  readonly last: PaymentWithWallet | undefined;
};

type Summary =
  | { readonly status: "loading" }
  | { readonly status: "failed" }
  | (Received & {
      readonly status: "read";
    });

const summaryOf = (loaded: Wire<OwnerActivity>): Summary => {
  if (!loaded.ok) {
    return { status: "failed" };
  }
  const combined = combinePayments(
    loaded.value.wallets.map((each) => ({ index: each.index, payments: each.activity.payments })),
    {},
  );
  return {
    status: "read",
    total: combined.total,
    count: combined.count,
    last: combined.payments[0],
  };
};

function Stat({
  label,
  summary,
  children,
  context,
}: {
  readonly label: string;
  readonly summary: Summary;
  readonly children: (received: Received) => ReactNode;
  readonly context?: (received: Received) => ReactNode;
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="flex min-h-8 items-center text-2xl group-data-[size=sm]/card:text-2xl">
          {summary.status === "loading" ? (
            <Skeleton className="h-6 w-24" />
          ) : summary.status === "failed" ? (
            <span className="text-muted-foreground">
              <span aria-hidden="true">—</span>
              <span className="sr-only">Ray couldn’t load your payments</span>
            </span>
          ) : (
            children(summary)
          )}
        </CardTitle>
      </CardHeader>
      {context === undefined || summary.status !== "read" ? null : (
        <CardContent className="text-xs text-muted-foreground">{context(summary)}</CardContent>
      )}
    </Card>
  );
}

function LastPayment({ paidAt }: { readonly paidAt: number | undefined }) {
  return paidAt === undefined ? (
    <span className="text-muted-foreground">None yet</span>
  ) : (
    <time
      dateTime={new Date(paidAt).toISOString()}
      title={exactDateTime(paidAt)}
      suppressHydrationWarning
    >
      {formatWhen(paidAt)}
    </time>
  );
}

function LastPaymentContext({
  payment,
  wallets,
}: {
  readonly payment: PaymentWithWallet;
  readonly wallets: ReadonlyArray<UnifiedWallet>;
}) {
  const wallet = wallets.find((each) => each.index === payment.walletIndex);
  return (
    <>
      <span className="tabular-nums">
        {formatUsdc(usdcOn(payment.chain, payment.amount))}&nbsp;USDC
      </span>{" "}
      on {rayChain(payment.chain).name}
      {wallet === undefined ? null : <> to {wallet.name}</>}
    </>
  );
}

function SummaryOf({
  activity,
  children,
}: {
  readonly activity: Promise<Wire<OwnerActivity>>;
  readonly children: (summary: Summary) => ReactNode;
}) {
  return children(summaryOf(use(activity)));
}

export function Overview({ data, activity, onWalletCreated }: OverviewProps) {
  return (
    <Suspense
      fallback={
        <OverviewBody
          data={data}
          summary={{ status: "loading" }}
          onWalletCreated={onWalletCreated}
        />
      }
    >
      <SummaryOf activity={activity}>
        {(summary) => (
          <OverviewBody data={data} summary={summary} onWalletCreated={onWalletCreated} />
        )}
      </SummaryOf>
    </Suspense>
  );
}

function OverviewBody({
  data,
  summary,
  onWalletCreated,
}: {
  readonly data: OwnerData;
  readonly summary: Summary;
  readonly onWalletCreated: (index: number) => void;
}) {
  const { wallets, apiKeys } = data;
  const walletCount = wallets.items.length;
  const keyCount = apiKeys.items.length;
  const firstWallet = wallets.items[0];

  const steps: ReadonlyArray<Step> = [
    {
      title: "Sign in with your Stellar wallet",
      done: true,
    },
    {
      title: "Create a Unified Wallet",
      done: walletCount > 0,
      action: <CreateWalletButton data={data} onCreated={onWalletCreated} size="sm" />,
      result: (
        <Button size="sm" variant="ghost" render={<Link to="/wallets" />}>
          Open Unified Wallets
        </Button>
      ),
    },
    {
      title: "Create an API key",
      done: keyCount > 0,
      action: (
        <Button size="sm" variant="outline" render={<Link to="/api-keys" />}>
          Create an API key
        </Button>
      ),
      result: (
        <Button size="sm" variant="ghost" render={<Link to="/api-keys" />}>
          Open API keys
        </Button>
      ),
    },
    {
      title: "Take your first payment",
      done: summary.status === "read" && summary.count > 0,
      action:
        firstWallet === undefined ? undefined : (
          <Button
            size="sm"
            variant="outline"
            render={<Link to="/wallets/$walletIndex" params={{ walletIndex: firstWallet.index }} />}
          >
            See the code
          </Button>
        ),
      result: (
        <Button size="sm" variant="ghost" render={<Link to="/payments" />}>
          Open payments
        </Button>
      ),
    },
  ];
  const done = steps.filter((step) => step.done).length;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Overview" />
      <div className="grid gap-4 sm:grid-cols-2">
        <Stat
          label="USDC received"
          summary={summary}
          context={(received) =>
            `from ${plural(received.count, { one: "payment", other: "payments" })}`
          }
        >
          {(received) => (
            <span title={`${formatUsdc(received.total)} USDC`}>
              {formatUsdcTile(received.total)}
            </span>
          )}
        </Stat>
        <Stat
          label="Last payment"
          summary={summary}
          context={(received) =>
            received.last === undefined ? null : (
              <LastPaymentContext payment={received.last} wallets={wallets.items} />
            )
          }
        >
          {(received) => <LastPayment paidAt={received.last?.paidAt} />}
        </Stat>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr] lg:items-start">
        <Card>
          <CardHeader>
            <CardTitle>Setup steps</CardTitle>
            <CardDescription>
              {done === steps.length ? "All done" : `${done} of ${steps.length} done`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="flex flex-col divide-y">
              {steps.map((step, index) => (
                <StepRow key={step.title} step={step} number={index + 1} />
              ))}
            </ol>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Chains</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y">
              {RAY_CHAINS.testnet.map((chain) => (
                <li
                  key={chain.slug}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <ChainName chain={chain.slug} className="text-sm" />
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    {chain.network}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
