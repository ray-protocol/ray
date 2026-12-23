import { withdrawalTotal } from "@rayprotocol/core/relayer";
import { WarningIcon } from "@phosphor-icons/react";
import { UsdcIcon } from "@/components/brand/marks";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { WithdrawalDetails } from "@/components/withdraw/status";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { IDLE_MS } from "@/lib/use-withdrawals";
import type { Withdrawals as WithdrawalsState } from "@/lib/use-withdrawals";
import { formatUsdcColumn } from "@/lib/usdc";
import { exactDateTime, formatWhen, seconds } from "@/lib/format";

export function Withdrawals({ withdrawals }: { readonly withdrawals: WithdrawalsState }) {
  if (!withdrawals.loaded) {
    return <Skeleton className="h-24 w-full" />;
  }
  if (withdrawals.value === undefined) {
    return (
      <Alert>
        <WarningIcon className="text-muted-foreground" />
        <AlertTitle>Ray couldn’t load your withdrawals</AlertTitle>
        <AlertDescription>It tries again in {seconds(IDLE_MS / 1000)}.</AlertDescription>
      </Alert>
    );
  }
  const totals = formatUsdcColumn(withdrawals.value.map(withdrawalTotal));
  return (
    <div className="flex flex-col gap-3">
      {withdrawals.value.length === 0 ? (
        <Empty className="ring-1 ring-border">
          <EmptyHeader>
            <EmptyTitle>No withdrawals yet</EmptyTitle>
            <EmptyDescription>
              Each withdrawal to Stellar shows here with its status and transactions.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="flex flex-col gap-3">
          {withdrawals.value.map((withdrawal, index) => (
            <li key={withdrawal.id}>
              <Card>
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <time
                      dateTime={new Date(withdrawal.createdAt).toISOString()}
                      suppressHydrationWarning
                      title={exactDateTime(withdrawal.createdAt)}
                      className="text-[13px] font-normal text-muted-foreground tabular-nums"
                    >
                      {formatWhen(withdrawal.createdAt)}
                    </time>
                    <span className="inline-flex items-center gap-1.5 tabular-nums">
                      <UsdcIcon />
                      {totals[index]}&nbsp;USDC
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <WithdrawalDetails withdrawal={withdrawal} />
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {withdrawals.error === undefined ? null : (
        <p role="status" className="text-xs text-muted-foreground">
          Ray couldn’t refresh this list. It tries again in {seconds(IDLE_MS / 1000)}.
        </p>
      )}
    </div>
  );
}
