import { KeyRoundIcon, PlusIcon, TriangleAlertIcon } from "lucide-react";
import type { ReactNode } from "react";
import { CopyButton } from "@/components/copy-button";
import { LoadFailed } from "@/components/load-failed";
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
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ApiKeyRecord, IssuedApiKey, Limited } from "@/lib/api";
import type { OwnerData } from "@/lib/use-owner-data";

const CREATED = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

const masked = (hint: string) => `ray_sk_…${hint}`;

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
        <span>
          Ray shows it once and keeps only its hash. After you hide it, only its last 4 characters
          stay.
        </span>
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
            Revoke key
          </Button>
        }
      />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Revoke {masked(apiKey.hint)}?</AlertDialogTitle>
          <AlertDialogDescription>
            Ray’s Facilitator answers 401 to this key at once, so servers that use it stop taking
            payments through Ray. You can’t undo this.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep the key</AlertDialogCancel>
          <AlertDialogCancel variant="destructive" onClick={onRevoke}>
            Revoke the key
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
          <EmptyMedia variant="icon">
            <KeyRoundIcon />
          </EmptyMedia>
          <EmptyTitle>No API key yet</EmptyTitle>
          <EmptyDescription>
            Your server sends the key to Ray’s Facilitator, which settles payments to your Receiving
            addresses and pays the gas. Another facilitator, such as CDP’s, needs no Ray key.
          </EmptyDescription>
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
          {keys.items.map((key) => (
            <TableRow key={key.id}>
              <TableCell className="pl-4">
                <span className="block font-mono text-[13px]">{masked(key.hint)}</span>
                <span className="block text-xs text-muted-foreground tabular-nums sm:hidden">
                  {CREATED.format(key.createdAt)}
                </span>
              </TableCell>
              <TableCell className="hidden text-muted-foreground tabular-nums sm:table-cell">
                {CREATED.format(key.createdAt)}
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
  const full = apiKeys.status === "ready" && apiKeys.value.items.length >= apiKeys.value.limit;

  const create = (
    <Button disabled={apiKeys.status !== "ready" || creatingKey || full} onClick={data.addKey}>
      {creatingKey ? <Spinner data-icon="inline-start" /> : <PlusIcon data-icon="inline-start" />}
      Create an API key
    </Button>
  );

  const count =
    apiKeys.status === "ready"
      ? `${apiKeys.value.items.length} of ${apiKeys.value.limit} keys. `
      : "";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="API keys"
        description={`${count}One key works for all your Unified Wallets. Ray shows a new key once and stores only its SHA‑256 hash.`}
        actions={apiKeys.status === "ready" && apiKeys.value.items.length > 0 ? create : undefined}
      />
      {issuedKey === undefined ? null : (
        <IssuedKey issued={issuedKey} onHide={data.forgetIssuedKey} />
      )}
      {apiKeys.status === "loading" ? <Skeleton className="h-32" /> : null}
      {apiKeys.status === "failed" ? (
        <LoadFailed what="API keys" message={apiKeys.message} onRetry={data.reload} />
      ) : null}
      {apiKeys.status === "ready" ? (
        <KeyTable keys={apiKeys.value} create={create} revoking={revoking} onRevoke={data.revoke} />
      ) : null}
    </div>
  );
}
