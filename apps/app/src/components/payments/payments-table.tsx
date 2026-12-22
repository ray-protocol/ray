import type { PaymentWithWallet } from "@rayprotocol/core/activity";
import { rayChain } from "@rayprotocol/core/chains";
import { usdcDecimalsOn } from "@rayprotocol/core/usdc";
import type { UnifiedWallet } from "@rayprotocol/core/owners";
import { ChainName, UsdcIcon } from "@/components/brand/marks";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatUsdc } from "@/lib/usdc";

const PAID = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

const short = (hex: string) => `${hex.slice(0, 6)}…${hex.slice(-4)}`;

function TransactionLink({ payment }: { readonly payment: PaymentWithWallet }) {
  return (
    <a
      href={payment.explorer}
      target="_blank"
      rel="noreferrer"
      title={payment.transactionHash}
      className="inline-flex min-h-8 items-center font-mono text-[13px] underline decoration-muted-foreground/50 underline-offset-4 transition-colors duration-150 hover:decoration-foreground"
    >
      {short(payment.transactionHash)}
      <span className="sr-only">, opens the {rayChain(payment.chain).name} block explorer</span>
    </a>
  );
}

function PaymentHeader({ showWallet }: { readonly showWallet: boolean }) {
  return (
    <TableHeader>
      <TableRow>
        <TableHead className="pl-4">Time</TableHead>
        {showWallet ? <TableHead className="hidden sm:table-cell">Wallet</TableHead> : null}
        <TableHead className="hidden sm:table-cell">Chain</TableHead>
        <TableHead className="hidden sm:table-cell">From</TableHead>
        <TableHead className="pr-4 text-right sm:pr-2">
          <span className="inline-flex items-center justify-end gap-1.5">
            <UsdcIcon />
            USDC
          </span>
        </TableHead>
        <TableHead className="hidden pr-4 sm:table-cell">Transaction</TableHead>
      </TableRow>
    </TableHeader>
  );
}

function PaymentRow({
  payment,
  walletName,
}: {
  readonly payment: PaymentWithWallet;
  readonly walletName: string | undefined;
}) {
  const sender = (
    <code className="font-mono text-[13px]" title={payment.sender}>
      {short(payment.sender)}
    </code>
  );
  return (
    <TableRow>
      <TableCell className="pl-4 whitespace-normal sm:whitespace-nowrap">
        <time
          dateTime={new Date(payment.paidAt).toISOString()}
          suppressHydrationWarning
          className="block text-muted-foreground tabular-nums"
        >
          {PAID.format(payment.paidAt)}
        </time>
        {walletName === undefined ? null : (
          <span className="block text-muted-foreground [overflow-wrap:anywhere] sm:hidden">
            {walletName}
          </span>
        )}
        <ChainName chain={payment.chain} className="flex sm:hidden" />
        <span className="block sm:hidden">{sender}</span>
      </TableCell>
      {walletName === undefined ? null : (
        <TableCell className="hidden max-w-48 truncate sm:table-cell" title={walletName}>
          {walletName}
        </TableCell>
      )}
      <TableCell className="hidden sm:table-cell">
        <ChainName chain={payment.chain} />
      </TableCell>
      <TableCell className="hidden sm:table-cell">{sender}</TableCell>
      <TableCell className="pr-4 text-right whitespace-normal sm:pr-2 sm:whitespace-nowrap">
        <span className="block font-mono text-[13px] tabular-nums [overflow-wrap:anywhere]">
          {formatUsdc(payment.amount, usdcDecimalsOn(payment.chain))}
        </span>
        <span className="flex justify-end sm:hidden">
          <TransactionLink payment={payment} />
        </span>
      </TableCell>
      <TableCell className="hidden pr-4 sm:table-cell">
        <TransactionLink payment={payment} />
      </TableCell>
    </TableRow>
  );
}

export function PaymentsTable({
  payments,
  wallets,
}: {
  readonly payments: ReadonlyArray<PaymentWithWallet>;
  readonly wallets?: ReadonlyArray<UnifiedWallet>;
}) {
  const nameOf = (index: number) =>
    wallets === undefined
      ? undefined
      : (wallets.find((wallet) => wallet.index === index)?.name ?? "");
  return (
    <div className="border">
      <Table>
        <PaymentHeader showWallet={wallets !== undefined} />
        <TableBody>
          {payments.map((payment) => (
            <PaymentRow
              key={`${payment.chain}-${payment.transactionHash}-${payment.logIndex}`}
              payment={payment}
              walletName={nameOf(payment.walletIndex)}
            />
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function PaymentsLoading({ showWallet }: { readonly showWallet: boolean }) {
  return (
    <div className="border" aria-hidden="true">
      <Table>
        <PaymentHeader showWallet={showWallet} />
        <TableBody>
          {[0, 1, 2].map((row) => (
            <TableRow key={row}>
              <TableCell className="pl-4">
                <Skeleton className="h-4 w-32" />
              </TableCell>
              {showWallet ? (
                <TableCell className="hidden sm:table-cell">
                  <Skeleton className="h-4 w-20" />
                </TableCell>
              ) : null}
              <TableCell className="hidden sm:table-cell">
                <Skeleton className="h-4 w-24" />
              </TableCell>
              <TableCell className="hidden sm:table-cell">
                <Skeleton className="h-4 w-24" />
              </TableCell>
              <TableCell className="pr-4 sm:pr-2">
                <Skeleton className="ml-auto h-4 w-10" />
              </TableCell>
              <TableCell className="hidden pr-4 sm:table-cell">
                <div className="flex min-h-8 items-center">
                  <Skeleton className="h-4 w-24" />
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
