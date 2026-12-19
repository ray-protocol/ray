import type { LegView, TransactionLink, WithdrawalView } from "@rayprotocol/core/relayer";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { formatUsdc } from "@/lib/usdc";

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
  readonly label: string;
}) {
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noreferrer"
      title={link.hash}
      className="inline-flex min-h-8 items-center gap-1.5 underline decoration-muted-foreground/50 underline-offset-4 transition-colors duration-150 hover:decoration-foreground"
    >
      <span>{label}</span>
      <code className="font-mono text-[13px] text-muted-foreground">{shortHash(link.hash)}</code>
      <span className="sr-only">, opens the block explorer</span>
    </a>
  );
}

function Leg({ leg }: { readonly leg: LegView }) {
  return (
    <li className="flex flex-col gap-1 py-3">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <span className="min-w-0 font-medium">{leg.name}</span>
        <span className="flex shrink-0 items-center gap-3">
          <span className="font-mono tabular-nums">{formatUsdc(leg.amount)}</span>
          <LegStatusBadge status={leg.status} />
        </span>
      </div>
      {leg.receiveMessage === undefined && leg.mintAndForward === undefined ? null : (
        <div className="flex flex-wrap gap-x-4 text-sm">
          {leg.receiveMessage === undefined ? null : (
            <HashLink link={leg.receiveMessage} label={leg.name} />
          )}
          {leg.mintAndForward === undefined ? null : (
            <HashLink link={leg.mintAndForward} label="Stellar" />
          )}
        </div>
      )}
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
          <HashLink link={withdrawal.withdraw} label="Withdrawal on Stellar" />
        </span>
      </div>
      <ul className="flex flex-col divide-y">
        {withdrawal.legs.map((leg) => (
          <Leg key={leg.chain} leg={leg} />
        ))}
      </ul>
      {withdrawal.note === undefined ? null : (
        <p role="status" className="border-t pt-3 text-sm text-pretty text-muted-foreground">
          {withdrawal.note}
        </p>
      )}
    </div>
  );
}
