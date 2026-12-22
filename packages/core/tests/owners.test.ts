import { Keypair } from "@stellar/stellar-base";
import { describe, expect, it } from "vite-plus/test";
import { createOwnerService } from "../owners.ts";
import { receivingAddress, stellarReceivingAddress, walletId } from "../wallets.ts";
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

  it("numbers them 0, 1 and 2 with the SDK's Wallet ID and Receiving addresses", async () => {
    const service = owners();

    const created = [
      (await service.createUnifiedWallet(SPIKE_OWNER, "Weather API")).unwrap(),
      (await service.createUnifiedWallet(SPIKE_OWNER, "Search API")).unwrap(),
      (await service.createUnifiedWallet(SPIKE_OWNER, "Maps API")).unwrap(),
    ];

    const expected = [
      { index: 0, name: "Weather API" },
      { index: 1, name: "Search API" },
      { index: 2, name: "Maps API" },
    ].map((wallet) => {
      const id = walletId(SPIKE_OWNER, wallet.index);
      return {
        ...wallet,
        walletId: id,
        receivingAddress: receivingAddress(id),
        stellarReceivingAddress: stellarReceivingAddress(id),
      };
    });
    expect(created).toEqual(expected);
    expect(created[0]?.stellarReceivingAddress).toBe(
      "CD4T2BQ4TBMGOWHY5D6VHRJP2VOZ5ZYYBPHZPHIS4FY55IRZRYOT23OL",
    );
    expect((await service.unifiedWallets(SPIKE_OWNER)).unwrap().items).toEqual(expected);
  });

  it("refuses a fourth", async () => {
    const service = owners();
    const owner = anOwner();
    await Promise.all([0, 1, 2].map(() => service.createUnifiedWallet(owner, "Main")));

    const fourth = await service.createUnifiedWallet(owner, "Main");

    expect(fourth.isErr() && fourth.error._tag).toBe("UnifiedWalletsFullError");
  });

  it("keeps each Owner's Unified Wallets apart", async () => {
    const service = owners();
    const [first, second] = [anOwner(), anOwner()];
    await service.createUnifiedWallet(first, "Main");
    await service.createUnifiedWallet(first, "Spare");

    const created = (await service.createUnifiedWallet(second, "Main")).unwrap();

    expect(created.index).toBe(0);
    expect((await service.unifiedWallets(second)).unwrap().items).toHaveLength(1);
  });
});

describe("Wallet names", () => {
  it("trims the spaces around a name", async () => {
    const service = owners();
    const owner = anOwner();

    const created = (await service.createUnifiedWallet(owner, "  Weather API \t")).unwrap();

    expect(created.name).toBe("Weather API");
    expect((await service.unifiedWallets(owner)).unwrap().items[0]?.name).toBe("Weather API");
  });

  it.for(["", "   ", "\n\t"])("refuses the empty name %j and creates nothing", async (name) => {
    const service = owners();
    const owner = anOwner();

    const created = await service.createUnifiedWallet(owner, name);

    expect(created.isErr() && created.error._tag).toBe("WalletNameEmptyError");
    expect(created.isErr() && created.error.message).toBe("Enter a Wallet name, like Weather API.");
    expect((await service.unifiedWallets(owner)).unwrap().items).toEqual([]);
  });

  it("takes 32 characters after trimming, counting each emoji and letter once", async () => {
    const service = owners();
    const owner = anOwner();
    const names = [` ${"a".repeat(32)} `, "東京".repeat(16), "👩‍💻".repeat(32)];

    const created = await Promise.all(
      names.map(async (name) => (await service.createUnifiedWallet(owner, name)).unwrap().name),
    );

    expect(created).toEqual(["a".repeat(32), "東京".repeat(16), "👩‍💻".repeat(32)]);
  });

  it("refuses a name of 33 characters with its length", async () => {
    const created = await owners().createUnifiedWallet(
      anOwner(),
      "Weather forecasts for Europe, v12",
    );

    expect(created.isErr() && created.error._tag).toBe("WalletNameTooLongError");
    expect(created.isErr() && created.error.message).toBe(
      "Shorten the Wallet name to 32 characters. It has 33.",
    );
  });

  it("lets two Unified Wallets of one Owner have the same name", async () => {
    const service = owners();
    const owner = anOwner();

    await service.createUnifiedWallet(owner, "Main");
    await service.createUnifiedWallet(owner, "Main");

    expect(
      (await service.unifiedWallets(owner)).unwrap().items.map(({ index, name }) => [index, name]),
    ).toEqual([
      [0, "Main"],
      [1, "Main"],
    ]);
  });

  it("renames a Unified Wallet and keeps its Wallet ID and Receiving address", async () => {
    const service = owners();
    const owner = anOwner();
    await service.createUnifiedWallet(owner, "Main");
    const before = (await service.createUnifiedWallet(owner, "Spare")).unwrap();

    const renamed = (await service.renameUnifiedWallet(owner, 1, " Search API ")).unwrap();

    const after = { ...before, name: "Search API" };
    expect(renamed).toEqual(after);
    expect((await service.unifiedWallets(owner)).unwrap().items.map(({ name }) => name)).toEqual([
      "Main",
      "Search API",
    ]);
  });

  it("refuses a rename to an empty or long name and keeps the old name", async () => {
    const service = owners();
    const owner = anOwner();
    await service.createUnifiedWallet(owner, "Main");

    const empty = await service.renameUnifiedWallet(owner, 0, "  ");
    const long = await service.renameUnifiedWallet(owner, 0, "x".repeat(40));

    expect(empty.isErr() && empty.error._tag).toBe("WalletNameEmptyError");
    expect(long.isErr() && long.error.message).toBe(
      "Shorten the Wallet name to 32 characters. It has 40.",
    );
    expect((await service.unifiedWallets(owner)).unwrap().items[0]?.name).toBe("Main");
  });

  it("answers not found to renaming a Unified Wallet the Owner doesn't have", async () => {
    const service = owners();
    const [owner, other] = [anOwner(), anOwner()];
    await service.createUnifiedWallet(other, "Main");

    const renamed = await service.renameUnifiedWallet(owner, 0, "Mine now");

    expect(renamed.isErr() && renamed.error._tag).toBe("UnifiedWalletNotFoundError");
    expect(renamed.isErr() && renamed.error.message).toBe(
      "You have no Unified Wallet with the number 0. Open it from your Unified Wallets.",
    );
    expect((await service.unifiedWallets(other)).unwrap().items[0]?.name).toBe("Main");
  });

  it("names the Unified Wallets that existed before names as Wallet 1, 2 and 3", async () => {
    const [owner, other] = [anOwner(), anOwner()];
    const service = createOwnerService({
      db: testDatabase({
        before: "0003",
        statements: [
          `INSERT INTO unified_wallets (owner, wallet_index, created_at) VALUES ('${owner}', 0, 1), ('${owner}', 1, 2), ('${owner}', 2, 3), ('${other}', 0, 4)`,
        ],
      }),
      now: () => 5,
      randomBytes: (length) => new Uint8Array(length),
      newId: () => "key",
    });

    const named = async (who: string) =>
      (await service.unifiedWallets(who)).unwrap().items.map(({ name }) => name);

    expect(await named(owner)).toEqual(["Wallet 1", "Wallet 2", "Wallet 3"]);
    expect(await named(other)).toEqual(["Wallet 1"]);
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
