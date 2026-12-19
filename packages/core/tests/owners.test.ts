import { Keypair } from "@stellar/stellar-base";
import { describe, expect, it } from "vite-plus/test";
import { createOwnerService } from "../owners.ts";
import { receivingAddress, walletId } from "../wallets.ts";
import { testDatabase } from "./database.ts";

const SPIKE_OWNER = "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP";

const owners = () => {
  let ids = 0;
  let clock = 1000;
  return createOwnerService({
    db: testDatabase(),
    now: () => (clock += 1),
    randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
    newId: () => `key-${(ids += 1)}`,
  });
};

const anOwner = () => Keypair.random().publicKey();

describe("Unified Wallets", () => {
  it("has none before the Owner creates one", async () => {
    const wallets = await owners().unifiedWallets(anOwner());

    expect(wallets.isOk() && wallets.value).toEqual({ items: [], limit: 3 });
  });

  it("numbers them 0, 1 and 2 with the SDK's Wallet ID and Receiving address", async () => {
    const service = owners();

    const created = [
      (await service.createUnifiedWallet(SPIKE_OWNER)).unwrap(),
      (await service.createUnifiedWallet(SPIKE_OWNER)).unwrap(),
      (await service.createUnifiedWallet(SPIKE_OWNER)).unwrap(),
    ];

    const expected = [0, 1, 2].map((index) => {
      const id = walletId(SPIKE_OWNER, index);
      return { index, walletId: id, receivingAddress: receivingAddress(id) };
    });
    expect(created).toEqual(expected);
    expect((await service.unifiedWallets(SPIKE_OWNER)).unwrap().items).toEqual(expected);
  });

  it("refuses a fourth", async () => {
    const service = owners();
    const owner = anOwner();
    await Promise.all([0, 1, 2].map(() => service.createUnifiedWallet(owner)));

    const fourth = await service.createUnifiedWallet(owner);

    expect(fourth.isErr() && fourth.error._tag).toBe("UnifiedWalletsFullError");
  });

  it("keeps each Owner's Unified Wallets apart", async () => {
    const service = owners();
    const [first, second] = [anOwner(), anOwner()];
    await service.createUnifiedWallet(first);
    await service.createUnifiedWallet(first);

    const created = (await service.createUnifiedWallet(second)).unwrap();

    expect(created.index).toBe(0);
    expect((await service.unifiedWallets(second)).unwrap().items).toHaveLength(1);
  });
});

describe("API keys", () => {
  it("shows a new key once, and lists it only by its hint", async () => {
    const service = owners();
    const owner = anOwner();

    const issued = (await service.createApiKey(owner)).unwrap();

    expect(issued.apiKey).toMatch(new RegExp(`^ray_sk_${owner}_[a-z2-7]{52}$`));
    expect((await service.apiKeys(owner)).unwrap()).toEqual({
      items: [{ id: issued.id, hint: issued.apiKey.slice(-4), createdAt: issued.createdAt }],
      limit: 10,
    });
  });

  it("finds the Owner of a key it issued", async () => {
    const service = owners();
    const owner = anOwner();
    const { apiKey } = (await service.createApiKey(owner)).unwrap();

    expect((await service.ownerOfApiKey(apiKey)).unwrap()).toBe(owner);
  });

  it.for([
    `ray_sk_${SPIKE_OWNER}_${"a".repeat(52)}`,
    "ray_sk_not-a-key",
    "sk_live_from_somewhere_else",
  ])("doesn't know the key %s", async (apiKey) => {
    const owner = await owners().ownerOfApiKey(apiKey);

    expect(owner.isErr() && owner.error._tag).toBe("UnknownApiKeyError");
  });

  it("stops taking a key once it is revoked", async () => {
    const service = owners();
    const owner = anOwner();
    const { id, apiKey } = (await service.createApiKey(owner)).unwrap();

    (await service.revokeApiKey(owner, id)).unwrap();

    const found = await service.ownerOfApiKey(apiKey);
    expect(found.isErr() && found.error._tag).toBe("UnknownApiKeyError");
    expect((await service.apiKeys(owner)).unwrap().items).toEqual([]);
  });

  it("refuses an eleventh key until the Owner revokes one", async () => {
    const service = owners();
    const owner = anOwner();
    const keys = await Promise.all(
      Array.from({ length: 10 }, async () => (await service.createApiKey(owner)).unwrap()),
    );

    const eleventh = await service.createApiKey(owner);
    (await service.revokeApiKey(owner, keys[0]?.id ?? "")).unwrap();

    expect(eleventh.isErr() && eleventh.error._tag).toBe("ApiKeysFullError");
    expect((await service.createApiKey(owner)).isOk()).toBe(true);
  });

  it("answers not found to revoking another Owner's key", async () => {
    const service = owners();
    const { id, apiKey } = (await service.createApiKey(anOwner())).unwrap();

    const revoked = await service.revokeApiKey(anOwner(), id);

    expect(revoked.isErr() && revoked.error._tag).toBe("ApiKeyNotFoundError");
    expect((await service.ownerOfApiKey(apiKey)).isOk()).toBe(true);
  });
});
