import { ArrowRightIcon, CheckIcon, PlusIcon } from "lucide-react";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { RAY_TESTNETS } from "@/lib/chains";
import { hrefOf } from "@/lib/route";
import { shortAddress } from "@/lib/snippet";
import type { OwnerData } from "@/lib/use-owner-data";
import { cn } from "@/lib/utils";

type OverviewProps = {
  readonly owner: string;
  readonly data: OwnerData;
  readonly onWalletCreated: (index: number) => void;
};

type Step = {
  readonly title: string;
  readonly detail: string;
  readonly done: boolean;
  readonly action?: ReactNode;
};

function StepRow({ step, number }: { readonly step: Step; readonly number: number }) {
  return (
    <li className="flex items-start gap-4 py-4 first:pt-0 last:pb-0">
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center border font-mono text-xs",
          step.done ? "border-primary bg-primary text-primary-foreground" : "text-muted-foreground",
        )}
        aria-hidden="true"
      >
        {step.done ? <CheckIcon className="size-3.5" /> : number}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-medium">{step.title}</span>
        <span className="text-xs text-muted-foreground">{step.detail}</span>
      </div>
      {step.done ? null : step.action}
    </li>
  );
}

function Stat({
  label,
  value,
  hint,
}: {
  readonly label: string;
  readonly value: ReactNode;
  readonly hint: string;
}) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="font-mono text-2xl tabular-nums group-data-[size=sm]/card:text-2xl">
          {value}
        </CardTitle>
      </CardHeader>
      <CardContent className="text-xs text-muted-foreground">{hint}</CardContent>
    </Card>
  );
}

export function Overview({ owner, data, onWalletCreated }: OverviewProps) {
  const { wallets, apiKeys, creatingWallet } = data;
  const walletCount = wallets.status === "ready" ? wallets.value.items.length : undefined;
  const keyCount = apiKeys.status === "ready" ? apiKeys.value.items.length : undefined;
  const firstWallet = wallets.status === "ready" ? wallets.value.items[0] : undefined;

  const createWallet = async () => {
    const wallet = await data.addWallet();
    if (wallet !== undefined) {
      onWalletCreated(wallet.index);
    }
  };

  const steps: ReadonlyArray<Step> = [
    {
      title: "Sign in with your Stellar wallet",
      detail: `${shortAddress(owner)} signed a SEP-10 challenge. Nothing went on-chain.`,
      done: true,
    },
    {
      title: "Create a Unified Wallet",
      detail: "You get a Wallet ID and one Receiving address for all three chains.",
      done: walletCount !== undefined && walletCount > 0,
      action: (
        <Button
          size="sm"
          disabled={walletCount === undefined || creatingWallet}
          onClick={() => void createWallet()}
        >
          {creatingWallet ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <PlusIcon data-icon="inline-start" />
          )}
          Create a wallet
        </Button>
      ),
    },
    {
      title: "Create an API key",
      detail: "Your server sends it to Ray’s Facilitator, which pays the gas.",
      done: keyCount !== undefined && keyCount > 0,
      action: (
        <Button size="sm" variant="outline" render={<a href={hrefOf({ view: "api-keys" })} />}>
          Create a key
        </Button>
      ),
    },
    {
      title: "Add the code to your x402 server",
      detail: "Open a Unified Wallet to copy server.ts with its Wallet ID.",
      done: false,
      action:
        firstWallet === undefined ? undefined : (
          <Button
            size="sm"
            variant="outline"
            render={<a href={hrefOf({ view: "wallet", index: firstWallet.index })} />}
          >
            See the code
            <ArrowRightIcon data-icon="inline-end" />
          </Button>
        ),
    },
  ];
  const done = steps.filter((step) => step.done).length;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Overview"
        description="Buyers pay USDC on Base Sepolia, Arbitrum Sepolia or Arc testnet into one Receiving address that only your Stellar wallet controls."
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Stat
          label="Unified Wallets"
          value={
            wallets.status === "ready" ? (
              `${wallets.value.items.length} of ${wallets.value.limit}`
            ) : (
              <Skeleton className="h-8 w-16" />
            )
          }
          hint="Each has its own Receiving address"
        />
        <Stat
          label="API keys"
          value={
            apiKeys.status === "ready" ? (
              `${apiKeys.value.items.length} of ${apiKeys.value.limit}`
            ) : (
              <Skeleton className="h-8 w-16" />
            )
          }
          hint="Shown once when you create it"
        />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr] lg:items-start">
        <Card>
          <CardHeader>
            <CardTitle>Setup steps</CardTitle>
            <CardDescription>
              {done} of {steps.length} done
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ol className="flex flex-col divide-y">
              {steps.map((step, index) => (
                <StepRow key={step.title} step={step} number={index + 1} />
              ))}
            </ol>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Ray’s chains</CardTitle>
            <CardDescription>The Receiving address is the same on each one.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y">
              {RAY_TESTNETS.map((chain) => (
                <li
                  key={chain.chainId}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <span className="text-sm">{chain.name}</span>
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    {chain.chainId}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
