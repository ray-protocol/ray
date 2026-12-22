import { WALLET_NAME_MAX_LENGTH, parseWalletName } from "@rayprotocol/core/owners";
import type { UnifiedWallet } from "@rayprotocol/core/owners";
import { useState } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import type { OwnerData } from "@/lib/use-owner-data";

type WalletNameDialogProps = {
  readonly trigger: ReactNode;
  readonly triggerVariant?: "default" | "outline";
  readonly triggerSize?: "default" | "sm";
  readonly triggerDisabled?: boolean;
  readonly title: string;
  readonly description: string;
  readonly submitLabel: string;
  readonly pendingLabel: string;
  readonly initialName: string;
  readonly onSave: (name: string) => Promise<string | undefined>;
};

export function WalletNameDialog({
  trigger,
  triggerVariant,
  triggerSize,
  triggerDisabled,
  title,
  description,
  submitLabel,
  pendingLabel,
  initialName,
  onSave,
}: WalletNameDialogProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(initialName);
  const [problem, setProblem] = useState<string>();
  const [saving, setSaving] = useState(false);

  const openChanged = (next: boolean) => {
    setOpen(next);
    if (next) {
      setName(initialName);
      setProblem(undefined);
    }
  };

  const save = async () => {
    const parsed = parseWalletName(name);
    if (parsed.isErr()) {
      setProblem(parsed.error.message);
      return;
    }
    setSaving(true);
    const failed = await onSave(parsed.value);
    setSaving(false);
    if (failed !== undefined) {
      setProblem(failed);
      return;
    }
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={openChanged}>
      <DialogTrigger
        render={<Button variant={triggerVariant} size={triggerSize} disabled={triggerDisabled} />}
      >
        {trigger}
      </DialogTrigger>
      <DialogContent>
        <form
          className="flex min-w-0 flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <DialogHeader className="pr-6">
            <DialogTitle className="[overflow-wrap:anywhere]">{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Field data-invalid={problem === undefined ? undefined : true}>
              <FieldLabel htmlFor="wallet-name">Wallet name</FieldLabel>
              <Input
                id="wallet-name"
                name="name"
                autoComplete="off"
                autoFocus
                value={name}
                aria-invalid={problem === undefined ? undefined : true}
                onChange={(event) => {
                  setName(event.target.value);
                  setProblem(undefined);
                }}
              />
              {problem === undefined ? (
                <FieldDescription>
                  Up to {WALLET_NAME_MAX_LENGTH} characters. Buyers never see it.
                </FieldDescription>
              ) : (
                <FieldError>{problem}</FieldError>
              )}
            </Field>
          </FieldGroup>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
            <Button type="submit" disabled={saving}>
              {saving ? <Spinner data-icon="inline-start" /> : null}
              {saving ? pendingLabel : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function CreateWalletButton({
  data,
  onCreated,
  disabled,
  size,
}: {
  readonly data: OwnerData;
  readonly onCreated: (index: number) => void;
  readonly disabled?: boolean;
  readonly size?: "sm" | "default";
}) {
  return (
    <WalletNameDialog
      trigger={
        <>
          {data.creatingWallet ? <Spinner data-icon="inline-start" /> : null}
          Create a Unified Wallet
        </>
      }
      triggerSize={size}
      triggerDisabled={disabled === true || data.creatingWallet}
      title="Create a Unified Wallet"
      description="Name it for what it’s used for. You can rename it at any time."
      submitLabel="Create Unified Wallet"
      pendingLabel="Creating…"
      initialName=""
      onSave={async (name) => {
        const created = await data.addWallet(name);
        if (created.isErr()) {
          return created.error.message;
        }
        onCreated(created.value.index);
        return undefined;
      }}
    />
  );
}

export function RenameWalletButton({
  data,
  wallet,
}: {
  readonly data: OwnerData;
  readonly wallet: UnifiedWallet;
}) {
  return (
    <WalletNameDialog
      trigger="Rename"
      triggerVariant="outline"
      title={`Rename “${wallet.name}”`}
      description="The Wallet ID and the Receiving address stay the same."
      submitLabel="Rename Unified Wallet"
      pendingLabel="Renaming…"
      initialName={wallet.name}
      onSave={async (name) => {
        const renamed = await data.renameWallet(wallet.index, name);
        return renamed.isErr() ? renamed.error.message : undefined;
      }}
    />
  );
}
