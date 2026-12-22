import type { WithdrawalView } from "@rayprotocol/core/relayer";
import { UsdcIcon } from "@/components/brand/marks";
import { WithdrawalDetails } from "@/components/withdraw/status";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { IDLE_MS } from "@/lib/use-withdrawals";
import type { Withdrawals as WithdrawalsState } from "@/lib/use-withdrawals";
import { formatUsdc } from "@/lib/usdc";
import { sumUsdc, usdcOn } from "@rayprotocol/core/usdc";
import type { UsdcAmount } from "@rayprotocol/core/usdc";

const STARTED = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

const total = (withdrawal: WithdrawalView): UsdcAmount =>
  sumUsdc(withdrawal.legs.map((leg) => usdcOn(leg.chain, leg.amount)));

export function Withdrawals({ withdrawals }: { readonly withdrawals: WithdrawalsState }) {
  if (!withdrawals.loaded) {
    return <Skeleton className="h-24 w-full" />;
  }
  if (withdrawals.value === undefined) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {withdrawals.error} Ray tries again in {IDLE_MS / 1000} seconds.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {withdrawals.value.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyTitle>No withdrawals yet</EmptyTitle>
            <EmptyDescription>
              A withdrawal moves USDC from the Receiving address to Stellar.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="flex flex-col gap-3">
          {withdrawals.value.map((withdrawal) => (
            <li key={withdrawal.id}>
              <Card>
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-baseline justify-between gap-x-4">
                    <time
                      dateTime={new Date(withdrawal.createdAt).toISOString()}
                      suppressHydrationWarning
                      className="text-sm font-normal text-muted-foreground tabular-nums"
                    >
                      {STARTED.format(withdrawal.createdAt)}
                    </time>
                    <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <UsdcIcon />
                      {formatUsdc(total(withdrawal))}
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
          Ray couldn’t refresh this list. It tries again in {IDLE_MS / 1000} seconds.
        </p>
      )}
    </div>
  );
}
