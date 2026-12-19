import type { ApiKeyRecord, IssuedApiKey, Limited, UnifiedWallet } from "@rayprotocol/core/owners";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { createApiKey, createUnifiedWallet, revokeApiKey } from "@/server/owner";
import { callServer } from "./wire.ts";

export type OwnerData = {
  readonly wallets: Limited<UnifiedWallet>;
  readonly apiKeys: Limited<ApiKeyRecord>;
  readonly issuedKey: IssuedApiKey | undefined;
  readonly creatingWallet: boolean;
  readonly creatingKey: boolean;
  readonly revoking: string | undefined;
  readonly addWallet: () => Promise<UnifiedWallet | undefined>;
  readonly addKey: () => void;
  readonly revoke: (id: string) => void;
  readonly forgetIssuedKey: () => void;
};

type Loaded = {
  readonly wallets: Limited<UnifiedWallet>;
  readonly apiKeys: Limited<ApiKeyRecord>;
};

export function useOwnerData(loaded: Loaded): OwnerData {
  const router = useRouter();
  const newWallet = useServerFn(createUnifiedWallet);
  const newKey = useServerFn(createApiKey);
  const dropKey = useServerFn(revokeApiKey);
  const [issuedKey, setIssuedKey] = useState<IssuedApiKey>();
  const [creatingWallet, setCreatingWallet] = useState(false);
  const [creatingKey, setCreatingKey] = useState(false);
  const [revoking, setRevoking] = useState<string>();

  const addWallet = async (): Promise<UnifiedWallet | undefined> => {
    setCreatingWallet(true);
    const created = await callServer(() => newWallet());
    await router.invalidate();
    setCreatingWallet(false);
    if (created.isErr()) {
      toast.error(created.error.message);
      return undefined;
    }
    toast.success(`Unified Wallet ${created.value.index} is ready`);
    return created.value;
  };

  const addKey = async () => {
    setCreatingKey(true);
    const created = await callServer(() => newKey());
    await router.invalidate();
    setCreatingKey(false);
    if (created.isErr()) {
      toast.error(created.error.message);
      return;
    }
    setIssuedKey(created.value);
  };

  const revoke = async (id: string) => {
    setRevoking(id);
    const revoked = await callServer(() => dropKey({ data: { id } }));
    await router.invalidate();
    setRevoking(undefined);
    if (revoked.isErr()) {
      toast.error(revoked.error.message);
      return;
    }
    setIssuedKey((key) => (key?.id === id ? undefined : key));
    toast.success("The API key is revoked");
  };

  return {
    wallets: loaded.wallets,
    apiKeys: loaded.apiKeys,
    issuedKey,
    creatingWallet,
    creatingKey,
    revoking,
    addWallet,
    addKey: () => void addKey(),
    revoke: (id) => void revoke(id),
    forgetIssuedKey: () => setIssuedKey(undefined),
  };
}
