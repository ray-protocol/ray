import type {
  LegView,
  StellarLegView,
  TransactionLink,
  WithdrawalView,
} from "@rayprotocol/core/relayer";
import type { ReactNode } from "react";
import { ChainName, StellarIcon, UsdcIcon } from "@/components/brand/marks";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { formatUsdc } from "@/lib/usdc";
import { usdcOn } from "@rayprotocol/core/usdc";

const shortHash = (hash: string) =>
  hash.length > 14 ? `${hash.slice(0, 8)}…${hash.slice(-6)}` : hash;

const WITHDRAWAL_VARIANT = {
  "In progress": "secondary",
  Done: "default",
  "Partly done": "outline",
  Failed: "destructive",
} as const;

const LEG_VARIANT = {
  Sending: "secondary",
  Arrived: "default",
  Failed: "destructive",
} as const;

export function WithdrawalStatusBadge({ status }: { readonly status: WithdrawalView["status"] }) {
  return (
    <Badge variant={WITHDRAWAL_VARIANT[status]}>
      {status === "In progress" ? <Spinner data-icon="inline-start" /> : null}
      {status}
    </Badge>
  );
}

function LegStatusBadge({ status }: { readonly status: LegView["status"] }) {
  return (
    <Badge variant={LEG_VARIANT[status]}>
      {status === "Sending" ? <Spinner data-icon="inline-start" /> : null}
      {status}
    </Badge>
  );
}

export function HashLink({
  link,
  label,
}: {
  readonly link: TransactionLink;
  readonly label: ReactNode;
}) {
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noreferrer"
      title={link.hash}
      className="inline-flex min-h-8 items-center gap-1.5 underline decoration-muted-foreground/50 underline-offset-4 transition-colors duration-150 hover:decoration-foreground"
    >
      <span className="inline-flex items-center gap-1.5">{label}</span>
      <code className="font-mono text-[13px] text-muted-foreground">{shortHash(link.hash)}</code>
      <span className="sr-only">, opens the block explorer</span>
    </a>
  );
}

function Leg({ leg }: { readonly leg: LegView }) {
  return (
    <li className="flex flex-col gap-1 py-3">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <ChainName chain={leg.chain} className="font-medium" />
        <span className="flex shrink-0 items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
            <UsdcIcon />
            {formatUsdc(usdcOn(leg.chain, leg.amount))}
          </span>
          <LegStatusBadge status={leg.status} />
        </span>
      </div>
      {leg.receiveMessage === undefined && leg.mintAndForward === undefined ? null : (
        <div className="flex flex-wrap gap-x-4 text-sm">
          {leg.receiveMessage === undefined ? null : (
            <HashLink link={leg.receiveMessage} label="Delivery" />
          )}
          {leg.mintAndForward === undefined ? null : (
            <HashLink
              link={leg.mintAndForward}
              label={
                <>
                  <StellarIcon />
                  Mint on Stellar
                </>
              }
            />
          )}
        </div>
      )}
      {leg.failure === undefined ? null : (
        <p className="text-sm text-pretty text-muted-foreground">{leg.failure}</p>
      )}
    </li>
  );
}

function StellarLeg({ leg }: { readonly leg: StellarLegView }) {
  return (
    <li className="flex flex-col gap-1 py-3">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <ChainName chain={leg.chain} className="font-medium" />
        <span className="flex shrink-0 items-center gap-3">
          <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
            <UsdcIcon />
            {formatUsdc(usdcOn(leg.chain, leg.amount))}
          </span>
          <LegStatusBadge status={leg.status} />
        </span>
      </div>
      {leg.failure === undefined ? null : (
        <p className="text-sm text-pretty text-muted-foreground">{leg.failure}</p>
      )}
    </li>
  );
}

export function WithdrawalDetails({ withdrawal }: { readonly withdrawal: WithdrawalView }) {
  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-x-4 border-b pb-2">
        <WithdrawalStatusBadge status={withdrawal.status} />
        <span className="text-sm">
          <HashLink
            link={withdrawal.withdraw}
            label={
              <>
                <StellarIcon />
                Withdrawal on Stellar
              </>
            }
          />
        </span>
      </div>
      <ul className="flex flex-col divide-y">
        {withdrawal.legs.map((leg) => (
          <Leg key={leg.chain} leg={leg} />
        ))}
        {withdrawal.stellarLeg === undefined ? null : <StellarLeg leg={withdrawal.stellarLeg} />}
      </ul>
      {withdrawal.note === undefined ? null : (
        <p role="status" className="border-t pt-3 text-sm text-pretty text-muted-foreground">
          {withdrawal.note}
        </p>
      )}
    </div>
  );
}
