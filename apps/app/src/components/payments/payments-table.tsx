import type { PaymentWithWallet } from "@rayprotocol/core/activity";
import { explorerAddress, rayChain } from "@rayprotocol/core/chains";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { usdcOn } from "@rayprotocol/core/usdc";
import type { UnifiedWallet } from "@rayprotocol/core/owners";
import { ChainName } from "@/components/brand/marks";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatUsdcColumn } from "@/lib/usdc";
import { exactDateTime, formatWhen, shortHash } from "@/lib/format";

const short = shortHash;

function TransactionLink({ payment }: { readonly payment: PaymentWithWallet }) {
  return (
    <a
      href={payment.explorer}
      target="_blank"
      rel="noreferrer"
      title={payment.transactionHash}
      className="inline-flex items-center font-mono text-xs text-muted-foreground underline decoration-transparent underline-offset-4 transition-colors duration-150 hover:text-foreground hover:decoration-foreground sm:min-h-8"
    >
      <code>{short(payment.transactionHash)}</code>
      <span className="sr-only">, opens the {rayChain(payment.chain).name} block explorer</span>
    </a>
  );
}

function WalletLink({ index, name }: { readonly index: number; readonly name: string }) {
  return (
    <Link
      to="/wallets/$walletIndex"
      params={{ walletIndex: index }}
      className="underline decoration-transparent underline-offset-4 transition-colors duration-150 hover:decoration-foreground"
    >
      {name}
    </Link>
  );
}

function PaymentHeader({ showWallet }: { readonly showWallet: boolean }) {
  return (
    <TableHeader>
      <TableRow>
        <TableHead className="pl-5">
          <span className="sm:hidden">Payment</span>
          <span className="hidden sm:inline">Time</span>
        </TableHead>
        {showWallet ? <TableHead className="hidden sm:table-cell">Unified Wallet</TableHead> : null}
        <TableHead className="hidden sm:table-cell">Chain</TableHead>
        <TableHead className="hidden sm:table-cell">From</TableHead>
        <TableHead className="pr-4 text-right sm:pr-10">Amount (USDC)</TableHead>
        <TableHead className="hidden pr-5 text-right sm:table-cell">Transaction</TableHead>
      </TableRow>
    </TableHeader>
  );
}

function PaymentRow({
  payment,
  walletName,
  amount,
}: {
  readonly payment: PaymentWithWallet;
  readonly walletName: string | undefined;
  readonly amount: string;
}) {
  const sender = (
    <a
      href={explorerAddress(rayChain(payment.chain), payment.sender)}
      target="_blank"
      rel="noreferrer"
      title={payment.sender}
      className="font-mono text-xs text-muted-foreground underline decoration-transparent underline-offset-4 transition-colors duration-150 hover:text-foreground hover:decoration-foreground"
    >
      <code>{short(payment.sender)}</code>
      <span className="sr-only">, opens the {rayChain(payment.chain).name} block explorer</span>
    </a>
  );
  return (
    <TableRow>
      <TableCell className="pl-5 align-top whitespace-normal sm:align-middle sm:whitespace-nowrap">
        <time
          dateTime={new Date(payment.paidAt).toISOString()}
          suppressHydrationWarning
          title={exactDateTime(payment.paidAt)}
          className="block text-muted-foreground tabular-nums"
        >
          {formatWhen(payment.paidAt)}
        </time>
        {walletName === undefined ? null : (
          <span className="block text-muted-foreground [overflow-wrap:anywhere] sm:hidden">
            <WalletLink index={payment.walletIndex} name={walletName} />
          </span>
        )}
        <ChainName chain={payment.chain} className="flex sm:hidden" />
        <span className="block sm:hidden">
          <span className="text-muted-foreground">From </span>
          {sender}
        </span>
      </TableCell>
      {walletName === undefined ? null : (
        <TableCell className="hidden max-w-48 truncate sm:table-cell" title={walletName}>
          <WalletLink index={payment.walletIndex} name={walletName} />
        </TableCell>
      )}
      <TableCell className="hidden sm:table-cell">
        <ChainName chain={payment.chain} className="flex" />
      </TableCell>
      <TableCell className="hidden sm:table-cell">{sender}</TableCell>
      <TableCell className="pr-4 text-right align-top whitespace-normal sm:pr-10 sm:align-middle sm:whitespace-nowrap">
        <span className="block tabular-nums [overflow-wrap:anywhere]">{amount}</span>
        <span className="flex justify-end sm:hidden">
          <TransactionLink payment={payment} />
        </span>
      </TableCell>
      <TableCell className="hidden pr-5 text-right sm:table-cell">
        <TransactionLink payment={payment} />
      </TableCell>
    </TableRow>
  );
}

export function PaymentsTable({
  payments,
  wallets,
  summary,
}: {
  readonly payments: ReadonlyArray<PaymentWithWallet>;
  readonly wallets?: ReadonlyArray<UnifiedWallet>;
  readonly summary?: ReactNode;
}) {
  const nameOf = (index: number) =>
    wallets === undefined
      ? undefined
      : (wallets.find((wallet) => wallet.index === index)?.name ?? "");
  const amounts = formatUsdcColumn(
    payments.map((payment) => usdcOn(payment.chain, payment.amount)),
  );
  return (
    <div className="overflow-hidden rounded-xl ring-1 ring-border">
      <Table>
        <PaymentHeader showWallet={wallets !== undefined} />
        <TableBody>
          {payments.map((payment, index) => (
            <PaymentRow
              amount={amounts[index] ?? ""}
              key={`${payment.chain}-${payment.transactionHash}-${payment.logIndex}`}
              payment={payment}
              walletName={nameOf(payment.walletIndex)}
            />
          ))}
        </TableBody>
      </Table>
      {summary === undefined ? null : (
        <div className="border-t border-border/70 px-5 py-3">{summary}</div>
      )}
    </div>
  );
}

export function PaymentsLoading({ showWallet }: { readonly showWallet: boolean }) {
  return (
    <div className="overflow-hidden rounded-xl ring-1 ring-border" aria-hidden="true">
      <Table>
        <PaymentHeader showWallet={showWallet} />
        <TableBody>
          {[0, 1, 2].map((row) => (
            <TableRow key={row}>
              <TableCell className="pl-5">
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
              <TableCell className="pr-4 sm:pr-10">
                <Skeleton className="ml-auto h-4 w-10" />
              </TableCell>
              <TableCell className="hidden pr-5 sm:table-cell">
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
