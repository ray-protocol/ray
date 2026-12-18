import { LogOutIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { ApiKeys } from "@/components/api-keys";
import { CopyButton } from "@/components/copy-button";
import { Integration } from "@/components/integration";
import { RayMark } from "@/components/ray-mark";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { UnifiedWallets } from "@/components/unified-wallets";
import {
  apiKeys as listApiKeys,
  createApiKey,
  createUnifiedWallet,
  revokeApiKey,
  unifiedWallets as listUnifiedWallets,
} from "@/lib/api";
import type { ApiError, ApiKeyRecord, NewApiKey, UnifiedWallet } from "@/lib/api";
import type { Session } from "@/lib/session";
import { shortAddress } from "@/lib/snippet";

type DashboardProps = {
  readonly session: Session;
  readonly onSignOut: (reason: string | undefined) => void;
};

export function Dashboard({ session, onSignOut }: DashboardProps) {
  const { owner, token } = session;
  const [wallets, setWallets] = useState<ReadonlyArray<UnifiedWallet>>();
  const [keys, setKeys] = useState<ReadonlyArray<ApiKeyRecord>>();
  const [newKey, setNewKey] = useState<NewApiKey>();
  const [creatingWallet, setCreatingWallet] = useState(false);
  const [creatingKey, setCreatingKey] = useState(false);
  const [revoking, setRevoking] = useState<string>();
  const [selected, setSelected] = useState(0);

  const failed = useCallback(
    (error: Readonly<Pick<ApiError, "_tag" | "message">>) => {
      if (error._tag === "SessionExpiredError") {
        onSignOut(error.message);
        return;
      }
      toast.error(error.message);
    },
    [onSignOut],
  );

  useEffect(() => {
    let current = true;
    void Promise.all([listUnifiedWallets(token), listApiKeys(token)]).then(
      ([walletList, keyList]) => {
        if (!current) {
          return;
        }
        walletList.match({ ok: setWallets, err: failed });
        keyList.match({ ok: setKeys, err: failed });
      },
    );
    return () => {
      current = false;
    };
  }, [token, failed]);

  const addWallet = async () => {
    setCreatingWallet(true);
    const created = await createUnifiedWallet(token);
    setCreatingWallet(false);
    created.match({
      ok: (wallet) => {
        setWallets((list) => [...(list ?? []), wallet]);
        setSelected(wallet.index);
        toast.success(`Unified Wallet ${wallet.index} is ready`);
      },
      err: failed,
    });
  };

  const addKey = async () => {
    setCreatingKey(true);
    const created = await createApiKey(token);
    setCreatingKey(false);
    created.match({
      ok: (key) => {
        setNewKey(key);
        setKeys((list) => [
          ...(list ?? []),
          { id: key.id, hint: key.hint, createdAt: key.createdAt },
        ]);
      },
      err: failed,
    });
  };

  const revoke = async (id: string) => {
    setRevoking(id);
    const revoked = await revokeApiKey(token, id);
    setRevoking(undefined);
    revoked.match({
      ok: () => {
        setKeys((list) => list?.filter((key) => key.id !== id));
        setNewKey((key) => (key?.id === id ? undefined : key));
        toast.success("The API key is revoked");
      },
      err: failed,
    });
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-6">
          <div className="flex items-center gap-2">
            <RayMark className="h-4 w-12 text-foreground" />
            <span className="text-sm font-medium">Ray</span>
            <Badge variant="outline" className="ml-2 hidden sm:inline-flex">
              Stellar testnet
            </Badge>
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <div className="hidden min-w-0 items-center sm:flex">
              <code className="font-mono text-xs whitespace-nowrap" title={owner}>
                {shortAddress(owner)}
              </code>
              <CopyButton text={owner} label="Copy your G… address" />
            </div>
            <Button variant="outline" onClick={() => onSignOut(undefined)}>
              <LogOutIcon data-icon="inline-start" />
              Sign out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-6 py-10">
        <div className="enter flex flex-col gap-2">
          <h1 className="text-3xl text-balance">
            Unified Wallets and API keys for{" "}
            <span className="whitespace-nowrap">{shortAddress(owner)}</span>
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Your Stellar wallet is the Owner. Only it can approve a Withdrawal from these Unified
            Wallets.
          </p>
        </div>
        <UnifiedWallets
          wallets={wallets}
          creating={creatingWallet}
          onCreate={() => void addWallet()}
        />
        <Separator />
        <ApiKeys
          apiKeys={keys}
          newKey={newKey}
          creating={creatingKey}
          revoking={revoking}
          onCreate={() => void addKey()}
          onRevoke={(id) => void revoke(id)}
          onDismissNewKey={() => setNewKey(undefined)}
        />
        <Separator />
        <Integration wallets={wallets ?? []} selected={selected} onSelect={setSelected} />
      </main>
    </div>
  );
}
