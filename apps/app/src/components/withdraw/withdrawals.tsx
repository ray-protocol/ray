import type { WithdrawalView } from "@rayprotocol/core/relayer";
import { WithdrawalDetails } from "@/components/withdraw/status";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { relayer } from "@/lib/relayer";
import { usePolled } from "@/lib/use-polled";
import { formatUsdc } from "@/lib/usdc";

const STARTED = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

const IN_PROGRESS_MS = 3000;
const IDLE_MS = 30_000;

const total = (withdrawal: WithdrawalView): string =>
  withdrawal.legs.reduce((sum, leg) => sum + BigInt(leg.amount), 0n).toString();

const delayFor = (latest: ReadonlyArray<WithdrawalView> | undefined): number =>
  latest?.some(({ status }) => status === "In progress") === true ? IN_PROGRESS_MS : IDLE_MS;

export function Withdrawals({
  owner,
  index,
  refreshKey,
}: {
  readonly owner: string;
  readonly index: number;
  readonly refreshKey: number;
}) {
  const polled = usePolled(
    () => relayer.history(owner, index),
    delayFor,
    `${owner}-${index}-${refreshKey}`,
  );
  return (
    <section aria-labelledby="withdrawals-title" className="flex flex-col gap-4">
      <h2 id="withdrawals-title" className="text-lg">
        Withdrawals
      </h2>
      {!polled.loaded ? (
        <Skeleton className="h-24 w-full" />
      ) : polled.value === undefined ? (
        <p role="status" className="text-sm text-muted-foreground">
          {polled.error} Ray asks again in {IDLE_MS / 1000} seconds.
        </p>
      ) : polled.value.length === 0 ? (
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
          {polled.value.map((withdrawal) => (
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
                    <span className="font-mono tabular-nums">
                      {formatUsdc(total(withdrawal))} USDC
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
      {polled.value !== undefined && polled.error !== undefined ? (
        <p role="status" className="text-xs text-muted-foreground">
          Ray couldn’t refresh this list. It tries again in {IDLE_MS / 1000} seconds.
        </p>
      ) : null}
    </section>
  );
}
