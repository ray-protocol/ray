import { EVM_TESTNETS } from "@rayprotocol/core/chains";
import { ChainName, UsdcIcon } from "@/components/brand/marks";

const RECEIVING_ADDRESS = "0xe807138d58d3fdD0fF9Fab6bcf0751bB291878FB";

export function PaymentFlow() {
  return (
    <div className="flex flex-col gap-6 border bg-card p-4 sm:p-8">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium">Unified Wallet 0</span>
        <span className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
          <UsdcIcon />
          USDC
        </span>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_1.5rem_minmax(0,1.2fr)] items-center sm:grid-cols-[minmax(0,1fr)_4rem_minmax(0,1.3fr)]">
        <ul className="flex flex-col gap-3">
          {EVM_TESTNETS.map((chain) => (
            <li key={chain.chainId} className="flex flex-col border bg-background px-3 py-2">
              <ChainName chain={chain.slug} className="text-xs sm:text-sm" />
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                Buyer pays $0.01
              </span>
            </li>
          ))}
        </ul>
        <svg
          viewBox="0 0 64 168"
          className="h-full w-full"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {[28, 84, 140].map((y, index) => (
            <g key={y}>
              <path
                d={`M0 ${y} C32 ${y} 32 84 64 84`}
                fill="none"
                stroke="var(--border)"
                strokeWidth="1.5"
              />
              <path
                d={`M0 ${y} C32 ${y} 32 84 64 84`}
                fill="none"
                stroke="var(--foreground)"
                strokeWidth="1.5"
                pathLength="100"
                className="flow-pulse"
                style={{ animationDelay: `${index * 0.7}s` }}
              />
            </g>
          ))}
        </svg>
        <div className="flex min-w-0 flex-col gap-1 bg-primary px-3 py-3 text-primary-foreground">
          <span className="text-xs">One Receiving address</span>
          <code className="font-mono text-[12px] leading-snug [overflow-wrap:anywhere]">
            {RECEIVING_ADDRESS}
          </code>
        </div>
      </div>
      <div className="flex min-w-0 flex-col border-t pt-5">
        <span className="text-sm">Your Stellar wallet withdraws</span>
        <span className="text-xs text-muted-foreground">
          One approval moves USDC from every chain to Stellar through CCTP.
        </span>
      </div>
    </div>
  );
}
