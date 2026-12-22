import type { ChainBalance, WalletAddresses } from "@rayprotocol/core/activity";
import { RAY_CHAINS, explorerAddress, rayChain } from "@rayprotocol/core/chains";
import type { RayChain } from "@rayprotocol/core/chains";
import { usdcDecimalsOn } from "@rayprotocol/core/usdc";
import { ChainName } from "@/components/brand/marks";
import { Skeleton } from "@/components/ui/skeleton";
import { formatUsdc } from "@/lib/usdc";
import { cn } from "@/lib/utils";

type ChainBalancesProps = {
  readonly balances: ReadonlyArray<ChainBalance> | undefined;
  readonly explorerFor?: WalletAddresses;
  readonly className?: string;
};

const addressOn = (chain: RayChain, wallet: WalletAddresses): string =>
  chain.kind === "evm" ? wallet.receivingAddress : wallet.stellarReceivingAddress;

export const REFRESH_SECONDS = 15;

const NAMES = new Intl.ListFormat("en-US", { type: "conjunction" });

export function unreadNotice(balances: ReadonlyArray<ChainBalance>): string | undefined {
  const names = [
    ...new Set(
      balances.flatMap((balance) =>
        balance.status === "unread" ? [rayChain(balance.chain).name] : [],
      ),
    ),
  ];
  return names.length === 0
    ? undefined
    : `${NAMES.format(names)} didn’t answer. Ray tries again in ${REFRESH_SECONDS} seconds.`;
}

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
      {formatUsdc(balance.balance, usdcDecimalsOn(balance.chain))}
    </span>
  );
}

export function ChainBalances({ balances, explorerFor, className }: ChainBalancesProps) {
  return (
    <ul className={cn("flex flex-col divide-y", className)}>
      {RAY_CHAINS.testnet.map((chain) => (
        <li key={chain.slug} className="flex min-h-9 items-center justify-between gap-3">
          {explorerFor === undefined ? (
            <ChainName chain={chain.slug} className="shrink-0 whitespace-nowrap" />
          ) : (
            <a
              href={explorerAddress(chain, addressOn(chain, explorerFor))}
              target="_blank"
              rel="noreferrer"
              className="flex min-h-9 shrink-0 items-center whitespace-nowrap underline decoration-muted-foreground/50 underline-offset-4 transition-colors duration-150 hover:decoration-foreground"
            >
              <ChainName chain={chain.slug} />
              <span className="sr-only">, opens its block explorer</span>
            </a>
          )}
          <Amount
            loading={balances === undefined}
            balance={balances?.find((balance) => balance.chain === chain.slug)}
          />
        </li>
      ))}
    </ul>
  );
}
