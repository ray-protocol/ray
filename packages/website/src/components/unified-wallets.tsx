import { PlusIcon, WalletCardsIcon } from "lucide-react";
import { Address } from "@/components/address";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import type { UnifiedWallet } from "@/lib/api";

export const UNIFIED_WALLETS_PER_OWNER = 3;

type UnifiedWalletsProps = {
  readonly wallets: ReadonlyArray<UnifiedWallet> | undefined;
  readonly creating: boolean;
  readonly onCreate: () => void;
};

export function UnifiedWallets({ wallets, creating, onCreate }: UnifiedWalletsProps) {
  const full = wallets !== undefined && wallets.length >= UNIFIED_WALLETS_PER_OWNER;
  const createButton = (
    <Button onClick={onCreate} disabled={wallets === undefined || creating}>
      {creating ? <Spinner data-icon="inline-start" /> : <PlusIcon data-icon="inline-start" />}
      Create a Unified Wallet
    </Button>
  );

  return (
    <section aria-labelledby="wallets-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="wallets-title" className="text-xl">
            Unified Wallets
          </h2>
          <p className="text-sm text-muted-foreground">
            {wallets === undefined
              ? "Loading your Unified Wallets"
              : `${wallets.length} of ${UNIFIED_WALLETS_PER_OWNER}. Each has one Receiving address on Base Sepolia, Arbitrum Sepolia and Arc testnet.`}
          </p>
        </div>
        {wallets !== undefined && wallets.length > 0 && !full ? createButton : null}
      </div>
      {wallets === undefined ? (
        <div className="grid gap-4 md:grid-cols-3">
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
        </div>
      ) : wallets.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <WalletCardsIcon />
            </EmptyMedia>
            <EmptyTitle>No Unified Wallet yet</EmptyTitle>
            <EmptyDescription>
              A Unified Wallet gives you a Wallet ID for your server and one Receiving address for
              Buyers. Ray computes both from your G… address, and deploys nothing.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{createButton}</EmptyContent>
        </Empty>
      ) : (
        <ul className="grid gap-4 md:grid-cols-3">
          {wallets.map((wallet) => (
            <li key={wallet.index} className="enter min-w-0">
              <Card className="h-full">
                <CardHeader>
                  <CardTitle className="text-sm">Unified Wallet {wallet.index}</CardTitle>
                  <CardDescription>Same address on all three chains.</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <Address label="Wallet ID" value={wallet.walletId} />
                  <Address label="Receiving address" value={wallet.receivingAddress} />
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {full ? (
        <p className="text-sm text-muted-foreground">
          An Owner has at most {UNIFIED_WALLETS_PER_OWNER} Unified Wallets, so Ray’s sponsored gas
          stays bounded.
        </p>
      ) : null}
    </section>
  );
}
