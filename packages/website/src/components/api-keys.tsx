import { KeyRoundIcon, PlusIcon, TriangleAlertIcon } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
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
import type { ApiKeyRecord, NewApiKey } from "@/lib/api";

const CREATED = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

type ApiKeysProps = {
  readonly apiKeys: ReadonlyArray<ApiKeyRecord> | undefined;
  readonly newKey: NewApiKey | undefined;
  readonly creating: boolean;
  readonly revoking: string | undefined;
  readonly onCreate: () => void;
  readonly onRevoke: (id: string) => void;
  readonly onDismissNewKey: () => void;
};

const masked = (hint: string) => `ray_sk_…${hint}`;

export function ApiKeys({
  apiKeys,
  newKey,
  creating,
  revoking,
  onCreate,
  onRevoke,
  onDismissNewKey,
}: ApiKeysProps) {
  const createButton = (
    <Button onClick={onCreate} disabled={apiKeys === undefined || creating}>
      {creating ? <Spinner data-icon="inline-start" /> : <PlusIcon data-icon="inline-start" />}
      Create an API key
    </Button>
  );

  return (
    <section aria-labelledby="api-keys-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="api-keys-title" className="text-xl">
            API keys for Ray’s Facilitator
          </h2>
          <p className="text-sm text-muted-foreground">
            One key works for all your Unified Wallets. Ray stores only a SHA-256 hash of each key.
          </p>
        </div>
        {apiKeys !== undefined && apiKeys.length > 0 ? createButton : null}
      </div>
      {newKey === undefined ? null : (
        <Alert className="enter border-foreground bg-accent p-3 text-accent-foreground">
          <AlertTitle className="flex items-center gap-2">
            <TriangleAlertIcon className="size-4 shrink-0" />
            Copy this key now
          </AlertTitle>
          <AlertDescription className="flex min-w-0 flex-col gap-2 text-accent-foreground">
            <span>Ray shows it once. After you close this, only its last 4 characters stay.</span>
            <span className="flex min-w-0 items-start gap-1 bg-background px-2 py-1">
              <code className="min-w-0 flex-1 pt-1.5 font-mono text-[13px] leading-snug [overflow-wrap:anywhere]">
                {newKey.apiKey}
              </code>
              <CopyButton text={newKey.apiKey} label="Copy the API key" />
            </span>
            <Button size="sm" variant="outline" className="self-start" onClick={onDismissNewKey}>
              I copied it
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {apiKeys === undefined ? (
        <Skeleton className="h-24" />
      ) : apiKeys.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <KeyRoundIcon />
            </EmptyMedia>
            <EmptyTitle>No API key yet</EmptyTitle>
            <EmptyDescription>
              Your server sends the key to Ray’s Facilitator, which settles payments to your
              Receiving addresses and pays the gas. Another facilitator, such as CDP’s, needs no Ray
              key.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{createButton}</EmptyContent>
        </Empty>
      ) : (
        <ul className="flex flex-col divide-y border">
          {apiKeys.map((key) => (
            <li key={key.id} className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 flex-col gap-0.5">
                <code className="font-mono text-[13px]">{masked(key.hint)}</code>
                <span className="text-xs text-muted-foreground">
                  Created {CREATED.format(key.createdAt)}
                </span>
              </div>
              <AlertDialog>
                <AlertDialogTrigger
                  render={
                    <Button
                      variant="destructive"
                      size="sm"
                      className="shrink-0"
                      disabled={revoking === key.id}
                    >
                      {revoking === key.id ? <Spinner data-icon="inline-start" /> : null}
                      Revoke
                    </Button>
                  }
                />
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Revoke {masked(key.hint)}?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Ray’s Facilitator answers 401 to this key at once, so servers that use it stop
                      taking payments through Ray. You can’t undo this.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep the key</AlertDialogCancel>
                    <AlertDialogCancel variant="destructive" onClick={() => onRevoke(key.id)}>
                      Revoke the key
                    </AlertDialogCancel>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
