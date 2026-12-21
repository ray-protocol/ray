import { Link } from "@tanstack/react-router";
import { CheckIcon } from "lucide-react";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { EVM_TESTNETS } from "@rayprotocol/core/chains";
import { ChainName } from "@/components/brand/marks";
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
  const walletCount = wallets.items.length;
  const keyCount = apiKeys.items.length;
  const firstWallet = wallets.items[0];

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
      detail: "You get a Wallet ID and one Receiving address for all 3 chains.",
      done: walletCount > 0,
      action: (
        <Button size="sm" disabled={creatingWallet} onClick={() => void createWallet()}>
          {creatingWallet ? <Spinner data-icon="inline-start" /> : null}
          Create a Unified Wallet
        </Button>
      ),
    },
    {
      title: "Create an API key",
      detail: "Your server sends it to Ray’s Facilitator, which pays the gas.",
      done: keyCount > 0,
      action: (
        <Button size="sm" variant="outline" render={<Link to="/api-keys" />}>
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
            render={<Link to="/wallets/$walletIndex" params={{ walletIndex: firstWallet.index }} />}
          >
            See the code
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
          value={`${wallets.items.length} of ${wallets.limit}`}
          hint="Each has its own Receiving address"
        />
        <Stat
          label="API keys"
          value={`${apiKeys.items.length} of ${apiKeys.limit}`}
          hint="Each is shown once, when you create it"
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
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y">
              {EVM_TESTNETS.map((chain) => (
                <li
                  key={chain.chainId}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                >
                  <ChainName chain={chain.slug} className="text-sm" />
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
