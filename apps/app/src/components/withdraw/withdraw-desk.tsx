import { RAY_CHAINS, rayChain } from "@rayprotocol/core/chains";
import type { ChainBalance } from "@rayprotocol/core/activity";
import type { RayChainName } from "@rayprotocol/core/chains";
import { withdrawalTotal } from "@rayprotocol/core/relayer";
import type { QuoteView } from "@rayprotocol/core/relayer";
import { allLegs, minLegAmountOn } from "@rayprotocol/core/withdrawals";
import { sumUsdc, usdcDecimal, usdcOn } from "@rayprotocol/core/usdc";
import { useState } from "react";
import { WithdrawScene } from "@/components/brand/illustrations";
import { ChainName, StellarIcon, UsdcIcon } from "@/components/brand/marks";
import { REFRESH_SECONDS } from "@/components/chain-balances";
import { WithdrawalDetails } from "@/components/withdraw/status";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { SegmentedControl, SegmentedControlItem } from "@/components/ui/segmented-control";
import { useNowMs } from "@/lib/clock";
import { usePolled } from "@/lib/use-polled";
import { callServer } from "@/lib/wire";
import { getWithdrawal } from "@/server/withdrawals";
import { useWithdrawFlow } from "@/lib/use-withdraw-flow";
import type { WithdrawRequest } from "@/lib/use-withdraw-flow";
import { formatUsdc, formatUsdcColumn, formatUsdcProse, subtractUsdc } from "@/lib/usdc";
import { EMPTY_AMOUNTS, legRequests, recipientOf } from "@/lib/withdraw-form";
import type { Amounts, RecipientChoice, WithdrawFormError } from "@/lib/withdraw-form";
import { formatList, seconds } from "@/lib/format";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";

type Balances = Readonly<Partial<Record<RayChainName, bigint>>>;

type WithdrawDeskProps = {
  readonly owner: string;
  readonly index: number;
  readonly balances: ReadonlyArray<ChainBalance> | undefined;
  readonly onSubmitted: () => void;
};

const balancesOf = (balances: ReadonlyArray<ChainBalance>): Balances =>
  Object.fromEntries(
    balances.flatMap((balance) =>
      balance.status === "read" ? [[balance.chain, BigInt(balance.balance)] as const] : [],
    ),
  );

const WARNING_TITLE: Readonly<Record<QuoteView["warnings"][number]["kind"], string>> = {
  noUsdcTrustline: "The recipient has no USDC trustline",
};

const plainDecimal = (units: bigint, chain: RayChainName): string =>
  usdcDecimal(usdcOn(chain, units)).replace(/\.?0+$/, "");

const wholeBalancesOn = (
  chains: ReadonlyArray<{ readonly slug: RayChainName }>,
  balances: Balances,
): ReadonlyArray<readonly [RayChainName, string]> =>
  chains.flatMap(({ slug }) => {
    const balance = balances[slug];
    return balance !== undefined && balance >= minLegAmountOn(slug)
      ? [[slug, plainDecimal(balance, slug)] as const]
      : [];
  });

const wholeBalances = (balances: Balances): Amounts => ({
  ...EMPTY_AMOUNTS,
  ...Object.fromEntries(wholeBalancesOn(RAY_CHAINS.testnet, balances)),
});

const countdown = (ms: number): string => {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

function ChainField({
  chain,
  balance,
  text,
  problem,
  onChange,
}: {
  readonly chain: RayChainName;
  readonly balance: bigint | undefined;
  readonly text: string;
  readonly problem: string | undefined;
  readonly onChange: (text: string) => void;
}) {
  const { name } = rayChain(chain);
  const minimum = minLegAmountOn(chain);
  const tooLow = balance !== undefined && balance < minimum;
  const note =
    balance === undefined
      ? `Ray couldn’t read this balance. It tries again in ${seconds(REFRESH_SECONDS)}.`
      : tooLow
        ? `Below the ${formatUsdcProse(usdcOn(chain, minimum))}\u00a0USDC minimum`
        : `Holds ${formatUsdc(usdcOn(chain, balance))}\u00a0USDC`;
  return (
    <Field
      data-invalid={problem === undefined ? undefined : true}
      data-disabled={tooLow || undefined}
    >
      <div className="flex items-baseline justify-between gap-3">
        <FieldLabel htmlFor={`amount-${chain}`}>
          <ChainName chain={chain}>{name}</ChainName>
        </FieldLabel>
        <span className="text-xs text-muted-foreground tabular-nums">{note}</span>
      </div>
      <InputGroup>
        <InputGroupInput
          id={`amount-${chain}`}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          value={text}
          disabled={tooLow}
          aria-invalid={problem === undefined ? undefined : true}
          className="tabular-nums"
          onChange={(event) => onChange(event.target.value)}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupText>
            <UsdcIcon />
            USDC
          </InputGroupText>
          <InputGroupButton
            disabled={balance === undefined || tooLow}
            onClick={() => balance !== undefined && onChange(plainDecimal(balance, chain))}
          >
            All
          </InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      {problem === undefined ? null : <FieldError>{problem}</FieldError>}
    </Field>
  );
}

function FormStep({
  owner,
  index,
  balances,
  problem,
  onQuote,
}: {
  readonly owner: string;
  readonly index: number;
  readonly balances: Balances;
  readonly problem: string | undefined;
  readonly onQuote: (request: WithdrawRequest) => void;
}) {
  const [amounts, setAmounts] = useState<Amounts>(() => wholeBalances(balances));
  const [recipient, setRecipient] = useState<RecipientChoice>({ kind: "owner" });
  const [invalid, setInvalid] = useState<WithdrawFormError>();

  const review = () => {
    const legs = legRequests(amounts, balances);
    const to = recipientOf(recipient, owner);
    if (legs.isErr()) {
      setInvalid(legs.error);
      return;
    }
    if (to.isErr()) {
      setInvalid(to.error);
      return;
    }
    setInvalid(undefined);
    onQuote({ index, recipient: to.value, legs: legs.value });
  };

  return (
    <>
      <div className="flex flex-col gap-6">
        {problem === undefined ? null : (
          <Alert variant="destructive">
            <AlertTitle>Ray couldn’t get a quote</AlertTitle>
            <AlertDescription>{problem}</AlertDescription>
          </Alert>
        )}
        <FieldGroup>
          <FieldSet>
            <FieldLegend>Amount per chain</FieldLegend>
            {RAY_CHAINS.testnet.map(({ slug }) => (
              <ChainField
                key={slug}
                chain={slug}
                balance={balances[slug]}
                text={amounts[slug]}
                problem={invalid?.field === slug ? invalid.message : undefined}
                onChange={(text) => setAmounts((current) => ({ ...current, [slug]: text }))}
              />
            ))}
            {invalid?.field === "legs" ? <FieldError>{invalid.message}</FieldError> : null}
          </FieldSet>
          <FieldSet>
            <FieldLegend>Recipient</FieldLegend>
            <SegmentedControl className="w-full" role="group" aria-label="Recipient">
              <SegmentedControlItem
                className="flex-1"
                aria-pressed={recipient.kind === "owner"}
                data-checked={recipient.kind === "owner" ? "" : undefined}
                onClick={() => setRecipient({ kind: "owner" })}
              >
                Your Stellar address
              </SegmentedControlItem>
              <SegmentedControlItem
                className="flex-1"
                aria-pressed={recipient.kind === "other"}
                data-checked={recipient.kind === "other" ? "" : undefined}
                onClick={() =>
                  recipient.kind === "other"
                    ? undefined
                    : setRecipient({ kind: "other", address: "" })
                }
              >
                Another address
              </SegmentedControlItem>
            </SegmentedControl>
            {recipient.kind === "owner" ? (
              <code className="rounded-lg bg-muted px-3 py-2.5 font-mono text-xs [overflow-wrap:anywhere]">
                {owner}
              </code>
            ) : (
              <Field data-invalid={invalid?.field === "recipient" ? true : undefined}>
                <FieldLabel htmlFor="recipient" className="sr-only">
                  Recipient address
                </FieldLabel>
                <Input
                  id="recipient"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="G…, C… or M…"
                  value={recipient.address}
                  aria-invalid={invalid?.field === "recipient" ? true : undefined}
                  className="font-mono text-[13px]"
                  onChange={(event) => setRecipient({ kind: "other", address: event.target.value })}
                />
                {invalid?.field === "recipient" ? <FieldError>{invalid.message}</FieldError> : null}
              </Field>
            )}
          </FieldSet>
        </FieldGroup>
      </div>
      <div className="flex flex-col gap-2">
        <Button onClick={review}>Review withdrawal</Button>
      </div>
    </>
  );
}

type ReviewRow = {
  readonly chain: RayChainName;
  readonly amount: string;
  readonly maxFee: string | undefined;
};

const reviewRows = (quote: QuoteView): ReadonlyArray<ReviewRow> =>
  allLegs(
    quote.legs,
    quote.stellarLeg === undefined
      ? undefined
      : { chain: quote.stellarLeg.chain, amount: quote.stellarLeg.amount, maxFee: undefined },
  );

function ReviewStep({
  quote,
  problem,
  signing,
  onSign,
  onBack,
  onRequote,
}: {
  readonly quote: QuoteView;
  readonly problem: string | undefined;
  readonly signing: boolean;
  readonly onSign: () => void;
  readonly onBack: () => void;
  readonly onRequote: () => void;
}) {
  const now = useNowMs(true);
  const remaining = quote.expiresAt - now;
  const lapsed = remaining <= 0;
  const rows = reviewRows(quote);
  const gross = withdrawalTotal(quote);
  const maxFees = sumUsdc(quote.legs.map((leg) => usdcOn(leg.chain, leg.maxFee)));
  const amounts = formatUsdcColumn([
    ...rows.map((row) => usdcOn(row.chain, row.amount)),
    gross,
    subtractUsdc(gross, maxFees),
  ]);
  const charged = rows.filter((row) => row.maxFee !== undefined);
  const fees = formatUsdcColumn([
    ...charged.map((row) => usdcOn(row.chain, row.maxFee ?? "0")),
    maxFees,
  ]);
  const feeOf = (row: ReviewRow): string | undefined =>
    row.maxFee === undefined ? undefined : fees[charged.indexOf(row)];
  return (
    <>
      <div className="flex flex-col gap-6">
        {problem === undefined ? null : (
          <Alert variant="destructive">
            <AlertTitle>Nothing was sent</AlertTitle>
            <AlertDescription>{problem}</AlertDescription>
          </Alert>
        )}
        {quote.warnings.map((warning) => (
          <Alert key={warning.kind}>
            <AlertTitle>{WARNING_TITLE[warning.kind]}</AlertTitle>
            <AlertDescription>{warning.message}</AlertDescription>
          </Alert>
        ))}
        <dl className="flex flex-col gap-1">
          <dt className="inline-flex items-center gap-1.5 text-muted-foreground">
            <StellarIcon />
            Recipient on Stellar
          </dt>
          <dd className="font-mono text-[13px] [overflow-wrap:anywhere]">{quote.recipient}</dd>
        </dl>
        <table className="w-full text-left">
          <caption className="sr-only">Amount and Circle fee for each chain</caption>
          <thead>
            <tr className="border-b text-muted-foreground">
              <th scope="col" className="py-2 font-normal">
                Chain
              </th>
              <th scope="col" className="py-2 text-right font-normal">
                Amount (USDC)
              </th>
              <th scope="col" className="py-2 text-right font-normal">
                Max Circle fee (USDC)
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row, index) => (
              <tr key={row.chain}>
                <th scope="row" className="min-h-9 py-2 font-normal">
                  <ChainName chain={row.chain} />
                </th>
                <td className="py-2 text-right tabular-nums">{amounts[index]}</td>
                <td className="py-2 text-right tabular-nums">
                  {feeOf(row) ?? (
                    <span className="text-muted-foreground">
                      <span aria-hidden="true">—</span>
                      <span className="sr-only">No Circle fee</span>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t">
              <th scope="row" className="py-2 font-normal">
                Total
              </th>
              <td className="py-2 text-right tabular-nums">{amounts.at(-2)}</td>
              <td className="py-2 text-right tabular-nums">{fees.at(-1)}</td>
            </tr>
            <tr>
              <th scope="row" className="py-2 font-medium">
                Minimum received on Stellar
              </th>
              <td className="py-2 text-right font-medium tabular-nums">{amounts.at(-1)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
        <p className="text-[13px] text-pretty text-muted-foreground" role="timer" aria-live="off">
          {lapsed ? (
            "This quote expired."
          ) : (
            <>
              The quote expires in <span className="tabular-nums">{countdown(remaining)}</span>.
            </>
          )}{" "}
          Ray pays the Stellar fee.
          {quote.legs.length === 0
            ? null
            : quote.stellarLeg === undefined
              ? " Circle takes its fee from each amount."
              : " Circle takes its fee from each amount except the Stellar one."}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        {lapsed ? (
          <Button onClick={onRequote}>Get a new quote</Button>
        ) : (
          <Button disabled={signing} onClick={onSign}>
            {signing ? <Spinner data-icon="inline-start" /> : null}
            {signing ? "Waiting for your wallet…" : "Sign and withdraw"}
          </Button>
        )}
        <Button variant="outline" disabled={signing} onClick={onBack}>
          Change amounts
        </Button>
      </div>
    </>
  );
}

function TrackingStep({ id, onAgain }: { readonly id: string; readonly onAgain: () => void }) {
  const polled = usePolled(
    () => callServer(() => getWithdrawal({ data: { id } })),
    (latest) => (latest?.status === "In progress" || latest === undefined ? 2000 : undefined),
    id,
  );
  return (
    <>
      <div className="flex flex-col gap-4">
        {polled.value === undefined ? (
          <Skeleton className="h-32 w-full" />
        ) : (
          <WithdrawalDetails withdrawal={polled.value} />
        )}
        {polled.error === undefined ? null : (
          <p role="status" className="text-[13px] text-muted-foreground">
            Ray couldn’t check this withdrawal. It tries again in {seconds(2)}.
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <Button variant="outline" onClick={onAgain}>
          Make another withdrawal
        </Button>
      </div>
    </>
  );
}

const nothingToWithdraw = (balances: Balances): boolean =>
  RAY_CHAINS.testnet.every(({ slug }) => {
    const balance = balances[slug];
    return balance !== undefined && balance < minLegAmountOn(slug);
  });

const minimums = (): string =>
  formatList([
    ...new Set(
      RAY_CHAINS.testnet.map(({ slug }) => formatUsdcProse(usdcOn(slug, minLegAmountOn(slug)))),
    ),
  ]);

function NothingToWithdraw() {
  return (
    <Empty className="flex-1">
      <div className="h-44 w-full max-w-md">
        <WithdrawScene />
      </div>
      <EmptyHeader>
        <EmptyTitle>Nothing to withdraw yet</EmptyTitle>
        <EmptyDescription>Withdrawals start at {minimums()}&nbsp;USDC per chain.</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

type PanelProps = Omit<WithdrawDeskProps, "balances"> & {
  readonly balances: ReadonlyArray<ChainBalance>;
};

function Panel({ owner, index, balances, onSubmitted }: PanelProps) {
  const { flow, requestQuote, sign, reset } = useWithdrawFlow(owner, onSubmitted);
  const [request, setRequest] = useState<WithdrawRequest>();
  const known = balancesOf(balances);
  const quote = (next: WithdrawRequest) => {
    setRequest(next);
    requestQuote(next);
  };
  switch (flow.step) {
    case "form":
      return nothingToWithdraw(known) ? (
        <NothingToWithdraw />
      ) : (
        <FormStep
          owner={owner}
          index={index}
          balances={known}
          problem={flow.problem}
          onQuote={quote}
        />
      );
    case "quoting":
      return (
        <>
          <div className="flex flex-col gap-3">
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-24 w-full" />
          </div>
          <div className="flex flex-col gap-2">
            <Button disabled>
              <Spinner data-icon="inline-start" />
              Getting a quote…
            </Button>
          </div>
        </>
      );
    case "review":
    case "signing":
      return (
        <ReviewStep
          key={flow.quote.expiresAt}
          quote={flow.quote}
          problem={flow.step === "review" ? flow.problem : undefined}
          signing={flow.step === "signing"}
          onSign={() => sign(flow.quote)}
          onBack={reset}
          onRequote={() => request !== undefined && requestQuote(request)}
        />
      );
    case "tracking":
      return <TrackingStep id={flow.id} onAgain={reset} />;
    default: {
      const unreachable: never = flow;
      return unreachable;
    }
  }
}

export function WithdrawDesk({ owner, index, balances, onSubmitted }: WithdrawDeskProps) {
  return (
    <section
      aria-labelledby="desk-title"
      className="flex flex-col gap-6 rounded-xl bg-card p-5 ring-1 ring-border"
    >
      <h2 id="desk-title" className="text-[15px]/5">
        Withdraw to Stellar
      </h2>
      {balances === undefined ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <div className="flex flex-1 flex-col gap-6">
          <Panel owner={owner} index={index} balances={balances} onSubmitted={onSubmitted} />
        </div>
      )}
    </section>
  );
}
