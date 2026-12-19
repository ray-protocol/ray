import { ArrowUpRightIcon, KeyRoundIcon } from "lucide-react";
import { CodeBlock } from "@/components/code-block";
import { Copyable } from "@/components/copyable";
import { LoadFailed } from "@/components/load-failed";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { UnifiedWallet } from "@/lib/api";
import { RAY_TESTNETS } from "@/lib/chains";
import { hrefOf } from "@/lib/route";
import { integrationSnippet } from "@/lib/snippet";
import type { OwnerData } from "@/lib/use-owner-data";

const INSTALL = "pnpm add @rayprotocol/x402 @x402/core @x402/evm @x402/hono hono";

type WalletDetailProps = { readonly index: number; readonly data: OwnerData };

function Detail({
  wallet,
  hasApiKey,
}: {
  readonly wallet: UnifiedWallet;
  readonly hasApiKey: boolean;
}) {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={`Unified Wallet ${wallet.index}`}
        description="Share the Receiving address with Buyers, and put the Wallet ID in your server. Only your Stellar wallet can withdraw what arrives."
      />
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Wallet ID and Receiving address</CardTitle>
            <CardDescription>
              Both come from your G… address and the number {wallet.index}. They never change.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Copyable label="Wallet ID" value={wallet.walletId} />
            <Copyable label="Receiving address" value={wallet.receivingAddress} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Block explorers</CardTitle>
            <CardDescription>
              See the Receiving address on each chain. It takes USDC before any contract is there.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y">
              {RAY_TESTNETS.map((chain) => (
                <li key={chain.chainId} className="py-1 first:pt-0 last:pb-0">
                  <a
                    href={`${chain.explorer}${wallet.receivingAddress}`}
                    target="_blank"
                    rel="noreferrer"
                    className="group flex min-h-10 items-center justify-between gap-3 text-sm underline-offset-4 hover:underline"
                  >
                    {chain.name}
                    <ArrowUpRightIcon className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground" />
                  </a>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
      <section aria-labelledby="code-title" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <h2 id="code-title" className="text-lg">
            Code for your x402 server
          </h2>
          <p className="max-w-2xl text-sm text-muted-foreground">
            A stock <code className="font-mono">@x402/hono</code> server with this Wallet ID. Put
            your API key in <code className="font-mono">RAY_API_KEY</code>.
          </p>
        </div>
        {hasApiKey ? null : (
          <Alert>
            <KeyRoundIcon />
            <AlertTitle>You have no API key yet</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-2">
              <span>The code needs one for Ray’s Facilitator.</span>
              <Button
                size="sm"
                variant="outline"
                render={<a href={hrefOf({ view: "api-keys" })} />}
              >
                Create an API key
              </Button>
            </AlertDescription>
          </Alert>
        )}
        <CodeBlock file="terminal" code={INSTALL} numbered={false} />
        <CodeBlock
          file="server.ts"
          code={integrationSnippet(wallet.walletId)}
          emphasis={wallet.walletId}
        />
      </section>
    </div>
  );
}

export function WalletDetail({ index, data }: WalletDetailProps) {
  const { wallets, apiKeys } = data;
  if (wallets.status === "loading") {
    return (
      <div className="flex flex-col gap-6">
        <Skeleton className="h-14 w-80" />
        <Skeleton className="h-64" />
      </div>
    );
  }
  if (wallets.status === "failed") {
    return <LoadFailed what="Unified Wallets" message={wallets.message} onRetry={data.reload} />;
  }
  const wallet = wallets.value.items.find((item) => item.index === index);
  if (wallet === undefined) {
    return (
      <PageHeader
        title={`No Unified Wallet ${index}`}
        description="You haven’t created this Unified Wallet. Go back to Unified Wallets to create the next one."
        actions={
          <Button variant="outline" render={<a href={hrefOf({ view: "wallets" })} />}>
            See your Unified Wallets
          </Button>
        }
      />
    );
  }
  const hasApiKey = apiKeys.status !== "ready" || apiKeys.value.items.length > 0;
  return <Detail wallet={wallet} hasApiKey={hasApiKey} />;
}
