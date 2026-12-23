import { CheckCircleIcon } from "@phosphor-icons/react";
import { combinePayments } from "@rayprotocol/core/activity";
import type { PaymentWithWallet } from "@rayprotocol/core/activity";
import type { UnifiedWallet } from "@rayprotocol/core/owners";
import type { UsdcAmount } from "@rayprotocol/core/usdc";
import { Link } from "@tanstack/react-router";
import { Suspense, use } from "react";
import type { ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts";
import { KeyScene, PaymentScene, WalletScene } from "@/components/brand/illustrations";
import { PageHeader } from "@/components/page-header";
import { PaymentsTable } from "@/components/payments/payments-table";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import type { ChartConfig } from "@/components/ui/chart";
import { Skeleton } from "@/components/ui/skeleton";
import { CreateWalletButton } from "@/components/wallet-name-dialog";
import { nowMs } from "@/lib/clock";
import { dailyReceived } from "@/lib/daily";
import type { DailyTotal } from "@/lib/daily";
import { plural } from "@/lib/format";
import type { OwnerData } from "@/lib/use-owner-data";
import { formatUsdc, formatUsdcTile } from "@/lib/usdc";
import type { Wire } from "@/lib/wire";
import type { OwnerActivity } from "@/server/activity";

type OverviewProps = {
  readonly data: OwnerData;
  readonly activity: Promise<Wire<OwnerActivity>>;
  readonly onWalletCreated: (index: number) => void;
};

const CHART_DAYS = 14;

const RECENT = 5;

type Received = {
  readonly total: UsdcAmount;
  readonly count: number;
  readonly recent: ReadonlyArray<PaymentWithWallet>;
  readonly daily: ReadonlyArray<DailyTotal>;
};

type Summary =
  | { readonly status: "loading" }
  | { readonly status: "failed" }
  | (Received & { readonly status: "read" });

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
    recent: combined.payments.slice(0, RECENT),
    daily: dailyReceived(combined.payments, nowMs(), CHART_DAYS),
  };
};

function SummaryOf({
  activity,
  children,
}: {
  readonly activity: Promise<Wire<OwnerActivity>>;
  readonly children: (summary: Summary) => ReactNode;
}) {
  return children(summaryOf(use(activity)));
}

const dayLabel = (ms: number): string =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(ms);

const CHART_CONFIG = {
  total: { label: "Received", color: "var(--foreground)" },
} satisfies ChartConfig;

function DailyChart({ daily }: { readonly daily: ReadonlyArray<DailyTotal> }) {
  const firstData = daily.findIndex((day) => day.total > 0);
  const start = firstData < 0 ? 0 : Math.min(firstData, daily.length - 7);
  const rows = daily.slice(start).map((day) => ({ day: dayLabel(day.dayStart), total: day.total }));
  return (
    <ChartContainer
      config={CHART_CONFIG}
      className="aspect-auto h-36 w-full"
      aria-label="USDC received per day"
    >
      <BarChart data={rows} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} />
        <XAxis
          dataKey="day"
          tickLine={false}
          axisLine={false}
          tickMargin={10}
          interval="preserveStartEnd"
          ticks={rows
            .filter((_, index) => (rows.length - 1 - index) % 3 === 0)
            .map((row) => row.day)}
        />
        <ChartTooltip
          cursor={{ fill: "var(--muted)" }}
          content={
            <ChartTooltipContent
              hideIndicator
              formatter={(value) => `${Number(value).toFixed(2)} USDC`}
            />
          }
        />
        <Bar dataKey="total" fill="var(--color-total)" fillOpacity={0.55} radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartContainer>
  );
}

function ReceivedPanel({ summary }: { readonly summary: Summary }) {
  return (
    <section
      aria-labelledby="received-title"
      className="grid gap-8 rounded-xl bg-card p-5 ring-1 ring-border md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:gap-12"
    >
      <div className="flex flex-col gap-3">
        <h2 id="received-title" className="text-[15px] font-medium">
          Received
        </h2>
        {summary.status === "loading" ? (
          <Skeleton className="h-10 w-40" />
        ) : summary.status === "failed" ? (
          <span className="text-4xl text-muted-foreground">
            <span aria-hidden="true">—</span>
            <span className="sr-only">Ray couldn’t load your payments</span>
          </span>
        ) : (
          <div className="flex flex-col gap-1.5">
            <span
              className="text-[40px]/10 font-medium tracking-tight tabular-nums"
              title={`${formatUsdc(summary.total)} USDC from ${plural(summary.count, { one: "payment", other: "payments" })}`}
            >
              {formatUsdcTile(summary.total)}
              <span className="ml-2 text-base font-normal text-muted-foreground">USDC</span>
            </span>
          </div>
        )}
      </div>
      {summary.status === "read" ? (
        <DailyChart daily={summary.daily} />
      ) : (
        <Skeleton className="h-36 w-full" />
      )}
    </section>
  );
}

type Step = {
  readonly title: string;
  readonly description: string;
  readonly scene: ReactNode;
  readonly done: boolean;
  readonly action: ReactNode;
  readonly doneAction: ReactNode;
};

function StepCard({ step }: { readonly step: Step }) {
  return (
    <li className="flex min-w-0 flex-col rounded-xl bg-card p-1.5 ring-1 ring-border">
      <div className="h-[132px] overflow-hidden rounded-md bg-muted/70">{step.scene}</div>
      <div className="flex flex-1 flex-col gap-3 px-3 pt-3 pb-3">
        <div className="flex flex-col gap-1">
          <h3 className="flex items-center justify-between gap-2 text-sm">
            {step.title}
            {step.done ? (
              <CheckCircleIcon weight="fill" className="size-4 text-success" aria-hidden="true" />
            ) : null}
          </h3>
          <p className="text-[13px] text-muted-foreground">{step.description}</p>
        </div>
        <div className="mt-auto flex">{step.done ? step.doneAction : step.action}</div>
      </div>
    </li>
  );
}

function GetStarted({ steps }: { readonly steps: ReadonlyArray<Step> }) {
  return (
    <section aria-labelledby="start-title" className="flex flex-col gap-3">
      <h2 id="start-title" className="text-[15px]">
        Get started
      </h2>
      <ul className="grid gap-3 md:grid-cols-3">
        {steps.map((step) => (
          <StepCard key={step.title} step={step} />
        ))}
      </ul>
    </section>
  );
}

function RecentPayments({
  payments,
  wallets,
}: {
  readonly payments: ReadonlyArray<PaymentWithWallet>;
  readonly wallets: ReadonlyArray<UnifiedWallet>;
}) {
  return (
    <section aria-labelledby="recent-title" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="recent-title" className="text-[15px]">
          Recent payments
        </h2>
        <Button size="sm" variant="ghost" className="-mr-2.5" render={<Link to="/payments" />}>
          See all payments
        </Button>
      </div>
      <PaymentsTable payments={payments} wallets={wallets} />
    </section>
  );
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
  const firstWallet = wallets.items[0];
  const hasPayments = summary.status === "read" && summary.count > 0;

  const steps: ReadonlyArray<Step> = [
    {
      title: "Create a Unified Wallet",
      description: "One Wallet ID that receives USDC on every chain.",
      scene: <WalletScene />,
      done: wallets.items.length > 0,
      action: <CreateWalletButton data={data} onCreated={onWalletCreated} size="sm" />,
      doneAction: (
        <Button size="sm" variant="outline" render={<Link to="/wallets" />}>
          Open Unified Wallets
        </Button>
      ),
    },
    {
      title: "Create an API key",
      description: "Your x402 server signs in to Ray’s Facilitator with it.",
      scene: <KeyScene />,
      done: apiKeys.items.length > 0,
      action: (
        <Button size="sm" render={<Link to="/api-keys" />}>
          Create an API key
        </Button>
      ),
      doneAction: (
        <Button size="sm" variant="outline" render={<Link to="/api-keys" />}>
          Open API keys
        </Button>
      ),
    },
    {
      title: "Take your first payment",
      description: "Put the Wallet ID in your server and charge a request.",
      scene: <PaymentScene />,
      done: hasPayments,
      action:
        firstWallet === undefined ? (
          <Button size="sm" variant="outline" disabled>
            Show the code
          </Button>
        ) : (
          <Button
            size="sm"
            variant="outline"
            render={<Link to="/wallets/$walletIndex" params={{ walletIndex: firstWallet.index }} />}
          >
            Show the code
          </Button>
        ),
      doneAction: (
        <Button size="sm" variant="outline" render={<Link to="/payments" />}>
          Open payments
        </Button>
      ),
    },
  ];
  const finished = steps.every((step) => step.done);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Overview" />
      <ReceivedPanel summary={summary} />
      {finished && summary.status === "read" ? (
        <RecentPayments payments={summary.recent} wallets={wallets.items} />
      ) : (
        <GetStarted steps={steps} />
      )}
    </div>
  );
}
