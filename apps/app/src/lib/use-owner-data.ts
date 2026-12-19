import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  apiKeys as listApiKeys,
  createApiKey,
  createUnifiedWallet,
  revokeApiKey,
  unifiedWallets as listUnifiedWallets,
} from "./api.ts";
import type { ApiError, ApiKeyRecord, IssuedApiKey, Limited, UnifiedWallet } from "./api.ts";

export type Load<T> =
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly value: T }
  | { readonly status: "failed"; readonly message: string };

export type OwnerData = {
  readonly wallets: Load<Limited<UnifiedWallet>>;
  readonly apiKeys: Load<Limited<ApiKeyRecord>>;
  readonly issuedKey: IssuedApiKey | undefined;
  readonly creatingWallet: boolean;
  readonly creatingKey: boolean;
  readonly revoking: string | undefined;
  readonly reload: () => void;
  readonly addWallet: () => Promise<UnifiedWallet | undefined>;
  readonly addKey: () => void;
  readonly revoke: (id: string) => void;
  readonly forgetIssuedKey: () => void;
};

const LOADING = { status: "loading" } as const;

const withItem = <T>(load: Load<Limited<T>>, item: T): Load<Limited<T>> =>
  load.status === "ready"
    ? { status: "ready", value: { ...load.value, items: [...load.value.items, item] } }
    : load;

export function useOwnerData(token: string, onSessionEnd: (reason: string) => void): OwnerData {
  const [wallets, setWallets] = useState<Load<Limited<UnifiedWallet>>>(LOADING);
  const [apiKeys, setApiKeys] = useState<Load<Limited<ApiKeyRecord>>>(LOADING);
  const [issuedKey, setIssuedKey] = useState<IssuedApiKey>();
  const [creatingWallet, setCreatingWallet] = useState(false);
  const [creatingKey, setCreatingKey] = useState(false);
  const [revoking, setRevoking] = useState<string>();
  const [attempt, setAttempt] = useState(0);

  const failed = useCallback(
    (error: Readonly<Pick<ApiError, "_tag" | "message">>): string => {
      if (error._tag === "SessionExpiredError") {
        onSessionEnd(error.message);
      }
      return error.message;
    },
    [onSessionEnd],
  );

  useEffect(() => {
    let current = true;
    void Promise.all([listUnifiedWallets(token), listApiKeys(token)]).then(
      ([walletList, keyList]) => {
        if (!current) {
          return;
        }
        setWallets(
          walletList.isOk()
            ? { status: "ready", value: walletList.value }
            : { status: "failed", message: failed(walletList.error) },
        );
        setApiKeys(
          keyList.isOk()
            ? { status: "ready", value: keyList.value }
            : { status: "failed", message: failed(keyList.error) },
        );
      },
    );
    return () => {
      current = false;
    };
  }, [token, failed, attempt]);

  const addWallet = async (): Promise<UnifiedWallet | undefined> => {
    setCreatingWallet(true);
    const created = await createUnifiedWallet(token);
    setCreatingWallet(false);
    if (created.isErr()) {
      toast.error(failed(created.error));
      return undefined;
    }
    setWallets((load) => withItem(load, created.value));
    toast.success(`Unified Wallet ${created.value.index} is ready`);
    return created.value;
  };

  const addKey = async () => {
    setCreatingKey(true);
    const created = await createApiKey(token);
    setCreatingKey(false);
    if (created.isErr()) {
      toast.error(failed(created.error));
      return;
    }
    const { id, hint, createdAt } = created.value;
    setIssuedKey(created.value);
    setApiKeys((load) => withItem(load, { id, hint, createdAt }));
  };

  const revoke = async (id: string) => {
    setRevoking(id);
    const revoked = await revokeApiKey(token, id);
    setRevoking(undefined);
    if (revoked.isErr()) {
      toast.error(failed(revoked.error));
      return;
    }
    setApiKeys((load) =>
      load.status === "ready"
        ? {
            status: "ready",
            value: { ...load.value, items: load.value.items.filter((key) => key.id !== id) },
          }
        : load,
    );
    setIssuedKey((key) => (key?.id === id ? undefined : key));
    toast.success("The API key is revoked");
  };

  return {
    wallets,
    apiKeys,
    issuedKey,
    creatingWallet,
    creatingKey,
    revoking,
    reload: () => {
      setWallets(LOADING);
      setApiKeys(LOADING);
      setAttempt((count) => count + 1);
    },
    addWallet,
    addKey: () => void addKey(),
    revoke: (id) => void revoke(id),
    forgetIssuedKey: () => setIssuedKey(undefined),
  };
}
