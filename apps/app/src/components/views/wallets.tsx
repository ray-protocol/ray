import { Link, useRouter } from "@tanstack/react-router";
import { Suspense, use } from "react";
import type { ReactNode } from "react";
import { ChainBalances } from "@/components/chain-balances";
import { LoadFailed } from "@/components/load-failed";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import type { Limited, UnifiedWallet } from "@rayprotocol/core/owners";
import type { OwnerData } from "@/lib/use-owner-data";
import type { Wire } from "@/lib/wire";
import type { OwnerBalances } from "@/server/activity";

type WalletsProps = {
  readonly data: OwnerData;
  readonly balances: Promise<Wire<OwnerBalances>>;
  readonly onWalletCreated: (index: number) => void;
};

const middle = (address: string) => `${address.slice(0, 8)}…${address.slice(-6)}`;

function WalletBalanceList({
  index,
  balances,
}: {
  readonly index: number;
  readonly balances: Promise<Wire<OwnerBalances>>;
}) {
  const loaded = use(balances);
  const chains = loaded.ok
    ? loaded.value.wallets.find((wallet) => wallet.index === index)?.chains
    : [];
  return <ChainBalances chains={chains ?? []} className="text-[13px]" />;
}

function WalletCard({
  wallet,
  balances,
}: {
  readonly wallet: UnifiedWallet;
  readonly balances: Promise<Wire<OwnerBalances>>;
}) {
  return (
    <li className="min-w-0">
      <Link
        to="/wallets/$walletIndex"
        params={{ walletIndex: wallet.index }}
        className="flex h-full flex-col gap-4 border bg-card p-4 transition-colors duration-150 hover:border-foreground focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="text-sm font-medium">Unified Wallet {wallet.index}</span>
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
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-xs text-muted-foreground">USDC balance</span>
          <Suspense fallback={<ChainBalances chains={undefined} className="text-[13px]" />}>
            <WalletBalanceList index={wallet.index} balances={balances} />
          </Suspense>
        </div>
      </Link>
    </li>
  );
}

function BalancesFailed({ balances }: { readonly balances: Promise<Wire<OwnerBalances>> }) {
  const router = useRouter();
  const loaded = use(balances);
  return loaded.ok ? null : (
    <LoadFailed what="balances" message={loaded.message} onRetry={() => void router.invalidate()} />
  );
}

function WalletList({
  wallets,
  balances,
  create,
}: {
  readonly wallets: Limited<UnifiedWallet>;
  readonly balances: Promise<Wire<OwnerBalances>>;
  readonly create: ReactNode;
}) {
  if (wallets.items.length === 0) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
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
        <WalletCard key={wallet.index} wallet={wallet} balances={balances} />
      ))}
    </ul>
  );
}

export function Wallets({ data, balances, onWalletCreated }: WalletsProps) {
  const { wallets, creatingWallet } = data;
  const full = wallets.items.length >= wallets.limit;

  const createWallet = async () => {
    const wallet = await data.addWallet();
    if (wallet !== undefined) {
      onWalletCreated(wallet.index);
    }
  };

  const create = (
    <Button disabled={creatingWallet || full} onClick={() => void createWallet()}>
      {creatingWallet ? <Spinner data-icon="inline-start" /> : null}
      Create a Unified Wallet
    </Button>
  );

  const actions = full ? (
    <Badge variant="outline">
      {wallets.items.length} of {wallets.limit} used
    </Badge>
  ) : (
    create
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Unified Wallets"
        description="Each Unified Wallet has its own Receiving address, the same on Base Sepolia, Arbitrum Sepolia and Arc testnet."
        actions={wallets.items.length > 0 ? actions : undefined}
      />
      {wallets.items.length > 0 ? (
        <Suspense fallback={null}>
          <BalancesFailed balances={balances} />
        </Suspense>
      ) : null}
      <WalletList wallets={wallets} balances={balances} create={create} />
    </div>
  );
}
