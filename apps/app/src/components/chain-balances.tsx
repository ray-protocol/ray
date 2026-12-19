import type { ChainBalance } from "@rayprotocol/core/activity";
import { EVM_TESTNETS, explorerAddress } from "@rayprotocol/core/chains";
import { ArrowUpRightIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { formatUsdc } from "@/lib/usdc";
import { cn } from "@/lib/utils";

type ChainBalancesProps = {
  readonly chains: ReadonlyArray<ChainBalance> | undefined;
  readonly explorerFor?: string;
  readonly className?: string;
};

const ROW = "flex min-h-9 items-center justify-between gap-3";

function Amount({
  loading,
  balance,
}: {
  readonly loading: boolean;
  readonly balance: ChainBalance | undefined;
}) {
  if (loading) {
    return <Skeleton className="h-4 w-14" />;
  }
  if (balance === undefined) {
    return <span className="text-muted-foreground">—</span>;
  }
  if (balance.status === "unread") {
    return <span className="text-right text-muted-foreground">No answer</span>;
  }
  return (
    <span className="min-w-0 text-right font-mono tabular-nums [overflow-wrap:anywhere]">
      {formatUsdc(balance.balance)}
    </span>
  );
}

export function ChainBalances({ chains, explorerFor, className }: ChainBalancesProps) {
  return (
    <ul className={cn("flex flex-col divide-y", className)}>
      {EVM_TESTNETS.map((chain) => {
        const balance = chains?.find((item) => item.chain === chain.slug);
        return (
          <li key={chain.slug} className={ROW}>
            {explorerFor === undefined ? (
              <span className="shrink-0 whitespace-nowrap">{chain.name}</span>
            ) : (
              <a
                href={explorerAddress(chain, explorerFor)}
                target="_blank"
                rel="noreferrer"
                className="group flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap underline-offset-4 hover:underline"
              >
                {chain.name}
                <ArrowUpRightIcon
                  aria-hidden="true"
                  className="size-3.5 shrink-0 text-muted-foreground transition-colors duration-150 group-hover:text-foreground"
                />
                <span className="sr-only">, opens its block explorer</span>
              </a>
            )}
            <Amount loading={chains === undefined} balance={balance} />
          </li>
        );
      })}
    </ul>
  );
}
