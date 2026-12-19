import type { ReactNode } from "react";
import { ArrowUpRightIcon, PlusIcon, WalletCardsIcon } from "lucide-react";
import { LoadFailed } from "@/components/load-failed";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import type { Limited, UnifiedWallet } from "@/lib/api";
import { hrefOf } from "@/lib/route";
import type { OwnerData } from "@/lib/use-owner-data";

type WalletsProps = { readonly data: OwnerData; readonly onWalletCreated: (index: number) => void };

const middle = (address: string) => `${address.slice(0, 8)}…${address.slice(-6)}`;

function WalletCard({ wallet }: { readonly wallet: UnifiedWallet }) {
  return (
    <li className="enter min-w-0">
      <a
        href={hrefOf({ view: "wallet", index: wallet.index })}
        className="group flex h-full flex-col gap-4 border bg-card p-4 transition-[transform,border-color] duration-200 ease-(--ease-out) hover:-translate-y-0.5 hover:border-foreground focus-visible:outline-2 focus-visible:outline-ring motion-reduce:hover:translate-y-0"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium">Unified Wallet {wallet.index}</span>
          <ArrowUpRightIcon className="size-4 text-muted-foreground transition-colors group-hover:text-foreground" />
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs text-muted-foreground">Wallet ID</span>
          <code className="font-mono text-[13px] [overflow-wrap:anywhere]">{wallet.walletId}</code>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs text-muted-foreground">Receiving address</span>
          <code className="truncate font-mono text-[13px]" title={wallet.receivingAddress}>
            {middle(wallet.receivingAddress)}
          </code>
        </div>
      </a>
    </li>
  );
}

function WalletList({
  wallets,
  create,
}: {
  readonly wallets: Limited<UnifiedWallet>;
  readonly create: ReactNode;
}) {
  if (wallets.items.length === 0) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <WalletCardsIcon />
          </EmptyMedia>
          <EmptyTitle>No Unified Wallet yet</EmptyTitle>
          <EmptyDescription>
            Ray computes the Wallet ID and the Receiving address from your G… address and a number.
            Nothing is deployed until your first Withdrawal.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>{create}</EmptyContent>
      </Empty>
    );
  }
  return (
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {wallets.items.map((wallet) => (
        <WalletCard key={wallet.index} wallet={wallet} />
      ))}
    </ul>
  );
}

export function Wallets({ data, onWalletCreated }: WalletsProps) {
  const { wallets, creatingWallet } = data;
  const full = wallets.status === "ready" && wallets.value.items.length >= wallets.value.limit;

  const createWallet = async () => {
    const wallet = await data.addWallet();
    if (wallet !== undefined) {
      onWalletCreated(wallet.index);
    }
  };

  const create = (
    <Button
      disabled={wallets.status !== "ready" || creatingWallet || full}
      onClick={() => void createWallet()}
    >
      {creatingWallet ? (
        <Spinner data-icon="inline-start" />
      ) : (
        <PlusIcon data-icon="inline-start" />
      )}
      Create a Unified Wallet
    </Button>
  );

  const actions = full ? (
    <Badge variant="outline">
      {wallets.value.items.length} of {wallets.value.limit} used
    </Badge>
  ) : (
    create
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Unified Wallets"
        description="Each Unified Wallet has its own Receiving address, the same on Base Sepolia, Arbitrum Sepolia and Arc testnet."
        actions={wallets.status === "ready" && wallets.value.items.length > 0 ? actions : undefined}
      />
      {wallets.status === "loading" ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <Skeleton className="h-52" />
          <Skeleton className="h-52" />
        </div>
      ) : null}
      {wallets.status === "failed" ? (
        <LoadFailed what="Unified Wallets" message={wallets.message} onRetry={data.reload} />
      ) : null}
      {wallets.status === "ready" ? <WalletList wallets={wallets.value} create={create} /> : null}
    </div>
  );
}
