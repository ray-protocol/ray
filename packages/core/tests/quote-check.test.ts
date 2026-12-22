import {
  Account,
  Address,
  Contract,
  Keypair,
  TransactionBuilder,
  nativeToScVal,
  xdr,
} from "@stellar/stellar-base";
import { describe, expect, it } from "vite-plus/test";
import { STELLAR_TESTNET } from "../chains.ts";
import { checkQuote } from "../relayer.ts";
import type { QuoteView } from "../relayer.ts";

const OWNER = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 1)).publicKey();
const OTHER = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 2)).publicKey();
const EXPIRES_AT = 1_800_000_300;

const leg = (domain: number, amount: bigint, maxFee: bigint) =>
  xdr.ScVal.scvMap([
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("amount"),
      val: nativeToScVal(amount, { type: "i128" }),
    }),
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("domain"),
      val: nativeToScVal(domain, { type: "u32" }),
    }),
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("max_fee"),
      val: nativeToScVal(maxFee, { type: "i128" }),
    }),
  ]);

type Changes = {
  readonly source?: string;
  readonly owner?: string;
  readonly index?: number;
  readonly recipient?: string;
  readonly legs?: ReadonlyArray<xdr.ScVal>;
  readonly expiresAt?: number;
  readonly contract?: string;
  readonly functionName?: string;
};

const transaction = (changes: Changes = {}) =>
  new TransactionBuilder(new Account(changes.source ?? OWNER, "41"), {
    fee: "100",
    networkPassphrase: STELLAR_TESTNET.networkPassphrase,
  })
    .addOperation(
      new Contract(changes.contract ?? STELLAR_TESTNET.rayRouter).call(
        changes.functionName ?? "withdraw",
        Address.fromString(changes.owner ?? OWNER).toScVal(),
        nativeToScVal(changes.index ?? 1, { type: "u32" }),
        nativeToScVal(changes.recipient ?? OWNER, { type: "string" }),
        xdr.ScVal.scvVec([
          ...(changes.legs ?? [leg(6, 25_000_000n, 3900n), leg(26, 3_000_000n, 468n)]),
        ]),
      ),
    )
    .setTimebounds(0, changes.expiresAt ?? EXPIRES_AT)
    .build()
    .toXDR();

const controllerTransaction = (changes: Changes & { readonly stellarAmount?: bigint } = {}) =>
  new TransactionBuilder(new Account(changes.source ?? OWNER, "41"), {
    fee: "100",
    networkPassphrase: STELLAR_TESTNET.networkPassphrase,
  })
    .addOperation(
      new Contract(changes.contract ?? STELLAR_TESTNET.rayController).call(
        changes.functionName ?? "withdraw",
        Address.fromString(changes.owner ?? OWNER).toScVal(),
        nativeToScVal(changes.index ?? 1, { type: "u32" }),
        nativeToScVal(changes.recipient ?? OWNER, { type: "string" }),
        nativeToScVal(changes.stellarAmount ?? 25_000_000n, { type: "i128" }),
        xdr.ScVal.scvVec([...(changes.legs ?? [])]),
      ),
    )
    .setTimebounds(0, changes.expiresAt ?? EXPIRES_AT)
    .build()
    .toXDR();

const quote = (changes: Partial<QuoteView> = {}): QuoteView => ({
  owner: OWNER,
  index: 1,
  walletId: "ray_x",
  receivingAddress: "0x0000000000000000000000000000000000000001",
  stellarReceivingAddress: "CCUGMDWP72NNV4YQFLVBBJ66EFWJCTILGD2R3GHK6QL3D6MEFHQCID6W",
  recipient: OWNER,
  transaction: transaction(),
  expiresAt: EXPIRES_AT * 1000,
  legs: [
    {
      chain: "base-sepolia",
      name: "Base Sepolia",
      domain: 6,
      amount: "25000000",
      maxFee: "3900",
      feeBps: 1.3,
      balance: "49000000",
    },
    {
      chain: "arc-testnet",
      name: "Arc testnet",
      domain: 26,
      amount: "3000000",
      maxFee: "468",
      feeBps: 1.3,
      balance: "3000000",
    },
  ],
  stellarLeg: undefined,
  warnings: [],
  ...changes,
});

const stellarQuote = (changes: Partial<QuoteView> = {}): QuoteView =>
  quote({
    transaction: controllerTransaction(),
    legs: [],
    stellarLeg: {
      chain: "stellar-testnet",
      name: "Stellar testnet",
      amount: "25000000",
      balance: "30000000",
    },
    ...changes,
  });

describe("checking a quote before the Owner signs it", () => {
  it("accepts a transaction that withdraws exactly what the quote shows", () => {
    expect(checkQuote(quote()).isOk()).toBe(true);
  });

  it.each([
    ["another recipient", { transaction: transaction({ recipient: OTHER }) }],
    ["another Unified Wallet number", { transaction: transaction({ index: 2 }) }],
    ["another Owner in the call", { transaction: transaction({ owner: OTHER }) }],
    ["another source account", { transaction: transaction({ source: OTHER }) }],
    [
      "a larger amount on a Leg",
      {
        transaction: transaction({ legs: [leg(6, 26_000_000n, 3900n), leg(26, 3_000_000n, 468n)] }),
      },
    ],
    [
      "a higher max fee on a Leg",
      {
        transaction: transaction({ legs: [leg(6, 25_000_000n, 9999n), leg(26, 3_000_000n, 468n)] }),
      },
    ],
    ["a missing Leg", { transaction: transaction({ legs: [leg(6, 25_000_000n, 3900n)] }) }],
    [
      "an extra Leg",
      {
        transaction: transaction({
          legs: [leg(6, 25_000_000n, 3900n), leg(26, 3_000_000n, 468n), leg(3, 1_000_000n, 1n)],
        }),
      },
    ],
    ["another time limit", { transaction: transaction({ expiresAt: EXPIRES_AT + 3600 }) }],
    ["another contract", { transaction: transaction({ contract: STELLAR_TESTNET.usdc }) }],
    ["another function", { transaction: transaction({ functionName: "other" }) }],
    ["text that isn't XDR", { transaction: "not xdr" }],
    ["a RayController.withdraw call", { transaction: controllerTransaction() }],
  ])("refuses a transaction with %s", (_, changes) => {
    const checked = checkQuote(quote(changes));

    expect(checked.isErr() && checked.error._tag).toBe("QuoteMismatchError");
  });
});

describe("checking a quote with a Stellar Leg before the Owner signs it", () => {
  it("accepts one RayController.withdraw that sends exactly the Stellar Leg the quote shows", () => {
    expect(checkQuote(stellarQuote()).isOk()).toBe(true);
  });

  it.each([
    ["another Stellar amount", { stellarAmount: 25_000_001n }],
    ["an EVM Leg next to the Stellar Leg", { legs: [leg(6, 25_000_000n, 3900n)] }],
    ["another recipient", { recipient: OTHER }],
    ["another Unified Wallet number", { index: 2 }],
    ["another Owner in the call", { owner: OTHER }],
    ["another source account", { source: OTHER }],
    ["another time limit", { expiresAt: EXPIRES_AT + 3600 }],
    ["another contract", { contract: STELLAR_TESTNET.usdc }],
    ["another function", { functionName: "other" }],
  ])("refuses a RayController.withdraw with %s", (_, changes) => {
    const checked = checkQuote(stellarQuote({ transaction: controllerTransaction(changes) }));

    expect(checked.isErr() && checked.error._tag).toBe("QuoteMismatchError");
  });

  it("refuses a RayRouter.withdraw call", () => {
    const checked = checkQuote(stellarQuote({ transaction: transaction() }));

    expect(checked.isErr() && checked.error._tag).toBe("QuoteMismatchError");
  });
});
