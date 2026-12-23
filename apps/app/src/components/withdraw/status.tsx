import type {
  LegView,
  StellarLegView,
  TransactionLink,
  WithdrawalView,
} from "@rayprotocol/core/relayer";
import type { ReactNode } from "react";
import { ChainIcon, ChainName, StellarIcon, UsdcIcon } from "@/components/brand/marks";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import { formatUsdcColumn } from "@/lib/usdc";
import { usdcOn } from "@rayprotocol/core/usdc";
import { shortHash } from "@/lib/format";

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
      className="inline-flex min-h-8 items-center gap-1.5 underline decoration-transparent underline-offset-4 transition-colors duration-150 hover:decoration-foreground"
    >
      <span className="inline-flex items-center gap-1.5">{label}</span>
      <code className="font-mono text-[13px] text-muted-foreground">{shortHash(link.hash)}</code>
      <span className="sr-only">, opens the block explorer</span>
    </a>
  );
}

function LegRow({
  leg,
  amount,
  links,
}: {
  readonly leg: Pick<LegView | StellarLegView, "chain" | "amount" | "status" | "failure">;
  readonly amount: string;
  readonly links?: ReactNode;
}) {
  return (
    <li className="flex flex-col gap-1 py-3">
      <div className="flex min-h-8 items-center justify-between gap-3">
        <ChainName chain={leg.chain} className="font-medium" />
        <span className="flex shrink-0 items-center gap-3">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <UsdcIcon />
            {amount}&nbsp;USDC
          </span>
          <LegStatusBadge status={leg.status} />
        </span>
      </div>
      {links}
      {leg.failure === undefined ? null : (
        <p className="text-[13px] text-pretty text-muted-foreground">{leg.failure}</p>
      )}
    </li>
  );
}

function Leg({ leg, amount }: { readonly leg: LegView; readonly amount: string }) {
  return (
    <LegRow
      leg={leg}
      amount={amount}
      links={
        leg.receiveMessage === undefined && leg.mintAndForward === undefined ? null : (
          <div className="flex flex-wrap gap-x-4 text-[13px]">
            {leg.receiveMessage === undefined ? null : (
              <HashLink
                link={leg.receiveMessage}
                label={
                  <>
                    <ChainIcon chain={leg.chain} className="size-4" />
                    Delivery on {leg.name}
                  </>
                }
              />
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
        )
      }
    />
  );
}

export function WithdrawalDetails({ withdrawal }: { readonly withdrawal: WithdrawalView }) {
  const amounts = formatUsdcColumn([
    ...withdrawal.legs.map((leg) => usdcOn(leg.chain, leg.amount)),
    ...(withdrawal.stellarLeg === undefined
      ? []
      : [usdcOn(withdrawal.stellarLeg.chain, withdrawal.stellarLeg.amount)]),
  ]);
  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-x-4 border-b pb-2">
        <WithdrawalStatusBadge status={withdrawal.status} />
        <span className="text-[13px]">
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
        {withdrawal.legs.map((leg, index) => (
          <Leg key={leg.chain} leg={leg} amount={amounts[index] ?? ""} />
        ))}
        {withdrawal.stellarLeg === undefined ? null : (
          <LegRow leg={withdrawal.stellarLeg} amount={amounts.at(-1) ?? ""} />
        )}
      </ul>
      {withdrawal.note === undefined ? null : (
        <p role="status" className="border-t pt-3 text-[13px] text-pretty text-muted-foreground">
          {withdrawal.note}
        </p>
      )}
    </div>
  );
}
