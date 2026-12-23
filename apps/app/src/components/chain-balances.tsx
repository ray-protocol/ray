import type { ChainBalance, WalletAddresses } from "@rayprotocol/core/activity";
import { walletAddressOn } from "@rayprotocol/core/wallets";
import { RAY_CHAINS, explorerAddress, rayChain } from "@rayprotocol/core/chains";
import { sumUsdc, usdcOn } from "@rayprotocol/core/usdc";
import { ChainName } from "@/components/brand/marks";
import { Skeleton } from "@/components/ui/skeleton";
import { formatUsdc, formatUsdcColumn } from "@/lib/usdc";
import { cn } from "@/lib/utils";
import { formatList, seconds } from "@/lib/format";

type ChainBalancesProps = {
  readonly balances: ReadonlyArray<ChainBalance> | undefined;
  readonly explorerFor?: WalletAddresses;
  readonly className?: string;
};

export const REFRESH_SECONDS = 15;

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
    : `${formatList(names)} didn’t answer. Ray tries again in ${seconds(REFRESH_SECONDS)}.`;
}

function Amount({
  loading,
  balance,
  text,
}: {
  readonly loading: boolean;
  readonly balance: ChainBalance | undefined;
  readonly text: string | undefined;
}) {
  if (loading) {
    return <Skeleton className="h-4 w-14" />;
  }
  if (balance === undefined) {
    return (
      <span className="text-muted-foreground">
        <span aria-hidden="true">—</span>
        <span className="sr-only">No balance</span>
      </span>
    );
  }
  if (balance.status === "unread") {
    return (
      <span className="text-muted-foreground" title="Ray couldn’t read this balance">
        <span aria-hidden="true">—</span>
        <span className="sr-only">Ray couldn’t read this balance</span>
      </span>
    );
  }
  return (
    <span
      className={cn(
        "min-w-0 text-right tabular-nums [overflow-wrap:anywhere]",
        BigInt(balance.balance) === 0n ? "text-muted-foreground" : undefined,
      )}
    >
      {text}
    </span>
  );
}

export function TotalBalance({
  balances,
}: {
  readonly balances: ReadonlyArray<ChainBalance> | undefined;
}) {
  if (balances === undefined) {
    return <Skeleton className="h-5 w-20" />;
  }
  const read = balances.flatMap((balance) =>
    balance.status === "read" ? [usdcOn(balance.chain, balance.balance)] : [],
  );
  return read.length === 0 ? (
    <span className="text-muted-foreground">
      <span aria-hidden="true">—</span>
      <span className="sr-only">No balance</span>
    </span>
  ) : (
    <>
      {formatUsdc(sumUsdc(read))}
      <span className="ml-1.5 text-[13px] font-normal text-muted-foreground">USDC</span>
    </>
  );
}

export function ChainBalances({ balances, explorerFor, className }: ChainBalancesProps) {
  const read = (balances ?? []).flatMap((balance) => (balance.status === "read" ? [balance] : []));
  const texts = formatUsdcColumn(read.map((balance) => usdcOn(balance.chain, balance.balance)));
  const textOf = (chain: string) => texts[read.findIndex((balance) => balance.chain === chain)];
  return (
    <ul className={cn("flex flex-col divide-y divide-border/70", className)}>
      {RAY_CHAINS.testnet.map((chain) => (
        <li key={chain.slug} className="flex min-h-9 items-center justify-between gap-3">
          {explorerFor === undefined ? (
            <ChainName chain={chain.slug} className="shrink-0 whitespace-nowrap" />
          ) : (
            <a
              href={explorerAddress(chain, walletAddressOn(explorerFor, chain.kind))}
              target="_blank"
              rel="noreferrer"
              title={`See this address on the ${chain.name} block explorer`}
              className="flex min-h-9 shrink-0 items-center whitespace-nowrap underline decoration-transparent underline-offset-4 transition-colors duration-150 hover:decoration-foreground focus-visible:decoration-foreground"
            >
              <ChainName chain={chain.slug} />
              <span className="sr-only">, opens its block explorer</span>
            </a>
          )}
          <Amount
            loading={balances === undefined}
            balance={balances?.find((balance) => balance.chain === chain.slug)}
            text={textOf(chain.slug)}
          />
        </li>
      ))}
    </ul>
  );
}
