import { TriangleAlertIcon } from "lucide-react";
import type { ReactNode } from "react";
import { CopyButton } from "@/components/copy-button";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ApiKeyRecord, IssuedApiKey, Limited } from "@rayprotocol/core/owners";
import type { OwnerData } from "@/lib/use-owner-data";
import { exactDateTime, formatCount, formatWhen, plural } from "@/lib/format";
import { cn } from "@/lib/utils";

const masked = (hint: string) => `ray_sk_…${hint}`;

function CreatedAt({ ms, className }: { readonly ms: number; readonly className?: string }) {
  return (
    <time
      dateTime={new Date(ms).toISOString()}
      title={exactDateTime(ms)}
      suppressHydrationWarning
      className={cn("text-muted-foreground tabular-nums", className)}
    >
      {formatWhen(ms)}
    </time>
  );
}

function IssuedKey({
  issued,
  onHide,
}: {
  readonly issued: IssuedApiKey;
  readonly onHide: () => void;
}) {
  return (
    <Alert className="enter border-foreground">
      <TriangleAlertIcon />
      <AlertTitle>Copy this key now</AlertTitle>
      <AlertDescription className="flex min-w-0 flex-col gap-3">
        <span>Ray won’t show it again.</span>
        <span className="flex min-w-0 items-start gap-1 border bg-muted/50 py-1 pr-1 pl-3">
          <code className="min-w-0 flex-1 py-1.5 font-mono text-[13px] leading-snug [overflow-wrap:anywhere]">
            {issued.apiKey}
          </code>
          <CopyButton text={issued.apiKey} label="Copy the API key" />
        </span>
        <Button size="sm" variant="outline" className="self-start" onClick={onHide}>
          Hide the key
        </Button>
      </AlertDescription>
    </Alert>
  );
}

function RevokeKey({
  apiKey,
  revoking,
  onRevoke,
}: {
  readonly apiKey: ApiKeyRecord;
  readonly revoking: boolean;
  readonly onRevoke: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger
        render={
          <Button variant="outline" size="sm" disabled={revoking}>
            {revoking ? <Spinner data-icon="inline-start" /> : null}
            {revoking ? "Revoking key…" : "Revoke key"}
          </Button>
        }
      />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Revoke {masked(apiKey.hint)}?</AlertDialogTitle>
          <AlertDialogDescription>
            Servers that use this key stop taking payments through Ray’s Facilitator at once. You
            can’t undo this.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogCancel variant="destructive" onClick={onRevoke}>
            Revoke key
          </AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function KeyTable({
  keys,
  create,
  revoking,
  onRevoke,
}: {
  readonly keys: Limited<ApiKeyRecord>;
  readonly create: ReactNode;
  readonly revoking: string | undefined;
  readonly onRevoke: (id: string) => void;
}) {
  if (keys.items.length === 0) {
    return (
      <Empty className="border border-dashed">
        <EmptyHeader>
          <EmptyTitle>No API keys yet</EmptyTitle>
          <EmptyDescription>Your x402 server needs one to use Ray’s Facilitator.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>{create}</EmptyContent>
      </Empty>
    );
  }
  return (
    <div className="overflow-x-auto border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="pl-4">Key</TableHead>
            <TableHead className="hidden sm:table-cell">Created</TableHead>
            <TableHead className="pr-4 text-right">
              <span className="sr-only">Action</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {keys.items
            .toSorted((a, b) => b.createdAt - a.createdAt)
            .map((key) => (
              <TableRow key={key.id}>
                <TableCell className="pl-4">
                  <code className="block font-mono text-[13px]">{masked(key.hint)}</code>
                  <CreatedAt ms={key.createdAt} className="block text-xs sm:hidden" />
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  <CreatedAt ms={key.createdAt} />
                </TableCell>
                <TableCell className="pr-4 text-right">
                  <RevokeKey
                    apiKey={key}
                    revoking={revoking === key.id}
                    onRevoke={() => onRevoke(key.id)}
                  />
                </TableCell>
              </TableRow>
            ))}
        </TableBody>
      </Table>
    </div>
  );
}

export function ApiKeys({ data }: { readonly data: OwnerData }) {
  const { apiKeys, issuedKey, creatingKey, revoking } = data;
  const full = apiKeys.items.length >= apiKeys.limit;

  const create = (
    <Button disabled={creatingKey || full} onClick={data.addKey}>
      {creatingKey ? <Spinner data-icon="inline-start" /> : null}
      {creatingKey ? "Creating an API key…" : "Create an API key"}
    </Button>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="API keys"
        actions={
          apiKeys.items.length === 0 ? undefined : full ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm text-muted-foreground">
                {formatCount(apiKeys.items.length)} of{" "}
                {plural(apiKeys.limit, { one: "API key", other: "API keys" })}. Revoke one to create
                another.
              </p>
              {create}
            </div>
          ) : (
            create
          )
        }
      />
      {issuedKey === undefined ? null : (
        <IssuedKey issued={issuedKey} onHide={data.forgetIssuedKey} />
      )}
      <KeyTable keys={apiKeys} create={create} revoking={revoking} onRevoke={data.revoke} />
    </div>
  );
}
