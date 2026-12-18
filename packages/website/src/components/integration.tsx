import { CodeView } from "@/components/code-view";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { UnifiedWallet } from "@/lib/api";
import { integrationSnippet, WALLET_ID_PLACEHOLDER } from "@/lib/snippet";

type IntegrationProps = {
  readonly wallets: ReadonlyArray<UnifiedWallet>;
  readonly selected: number;
  readonly onSelect: (index: number) => void;
};

export function Integration({ wallets, selected, onSelect }: IntegrationProps) {
  const walletId =
    wallets.find((wallet) => wallet.index === selected)?.walletId ?? WALLET_ID_PLACEHOLDER;

  return (
    <section aria-labelledby="integration-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="integration-title" className="text-xl">
            Code for your x402 server
          </h2>
          <p className="text-sm text-muted-foreground">
            Add <code className="font-mono">@rayprotocol/x402</code> to a stock{" "}
            <code className="font-mono">@x402/hono</code> server and put the API key in{" "}
            <code className="font-mono">RAY_API_KEY</code>.
          </p>
        </div>
        {wallets.length > 1 ? (
          <ToggleGroup
            variant="outline"
            value={[String(selected)]}
            onValueChange={(value) => {
              const index = Number(value[0]);
              if (Number.isInteger(index)) {
                onSelect(index);
              }
            }}
            aria-label="Unified Wallet in the code"
          >
            {wallets.map((wallet) => (
              <ToggleGroupItem key={wallet.index} value={String(wallet.index)}>
                Wallet {wallet.index}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        ) : null}
      </div>
      <CodeView
        file="server.ts"
        code={integrationSnippet(walletId)}
        highlight={walletId}
        copyable={walletId !== WALLET_ID_PLACEHOLDER}
      />
    </section>
  );
}
