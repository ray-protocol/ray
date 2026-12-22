import { describe, expect, it } from "vite-plus/test";
import {
  Account,
  Address,
  Contract,
  Keypair,
  TransactionBuilder,
  nativeToScVal,
  xdr,
} from "@stellar/stellar-sdk";
import { STELLAR_TESTNET } from "@rayprotocol/core/chains";
import { feeBump, inspectWithdrawal, signTransaction, withdrawOperation } from "../transactions.ts";

const owner = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 1));

const LEGS = [
  { domain: 6, amount: 1_000_000n, maxFee: 156n },
  { domain: 26, amount: 25_000_000n, maxFee: 3250n },
];
const relayer = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 2));

const STELLAR_CLI_ROUTER_ARGS = [
  "AAAAEgAAAAAAAAAAI+DT5Jq8nlChWXieslO3Yt+OmADwoBH53UDCrsLhEcA=",
  "AAAAAwAAAAc=",
  "AAAADgAAAEVNQVI2QlU3RVRLNko0VUZCTEY0SjVNU1RXNVJON0RVWUFEWUtBRVBaM1ZBTUZMV0M0RUk0QUFBQUFBQUFBQUFBQTdGVUUAAAA=",
  "AAAAEAAAAAEAAAACAAAAEQAAAAEAAAADAAAADwAAAAZhbW91bnQAAAAAAAoAAAAAAAAAAAAAAAABfXhAAAAADwAAAAZkb21haW4AAAAAAAMAAAAGAAAADwAAAAdtYXhfZmVlAAAAAAoAAAAAAAAAAAAAAAAAAAyyAAAAEQAAAAEAAAADAAAADwAAAAZhbW91bnQAAAAAAAp/////////////////////AAAADwAAAAZkb21haW4AAAAAAAMAAAAaAAAADwAAAAdtYXhfZmVlAAAAAAoAAAAAAAAAAAAAAAAAAAAA",
];

const STELLAR_CLI_CONTROLLER_ARGS = [
  "AAAAEgAAAAAAAAAAI+DT5Jq8nlChWXieslO3Yt+OmADwoBH53UDCrsLhEcA=",
  "AAAAAwAAAAc=",
  "AAAADgAAAEVNQVI2QlU3RVRLNko0VUZCTEY0SjVNU1RXNVJON0RVWUFEWUtBRVBaM1ZBTUZMV0M0RUk0QUFBQUFBQUFBQUFBQTdGVUUAAAA=",
  "AAAACgAAAAAAAAAAAAAAAAF9eEA=",
  "AAAAEAAAAAEAAAAA",
];

const STELLAR_CLI_BOTH_ARGS = [
  ...STELLAR_CLI_CONTROLLER_ARGS.slice(0, 4),
  "AAAAEAAAAAEAAAACAAAAEQAAAAEAAAADAAAADwAAAAZhbW91bnQAAAAAAAoAAAAAAAAAAAAAAAABfXhAAAAADwAAAAZkb21haW4AAAAAAAMAAAAGAAAADwAAAAdtYXhfZmVlAAAAAAoAAAAAAAAAAAAAAAAAAAyyAAAAEQAAAAEAAAADAAAADwAAAAZhbW91bnQAAAAAAAp/////////////////////AAAADwAAAAZkb21haW4AAAAAAAMAAAAaAAAADwAAAAdtYXhfZmVlAAAAAAoAAAAAAAAAAAAAAAAAAAAA",
];

const scVals = (args: ReadonlyArray<string>) => args.map((arg) => xdr.ScVal.fromXDR(arg, "base64"));

const ownersTransaction = () =>
  new TransactionBuilder(new Account(owner.publicKey(), "41"), {
    fee: "100",
    networkPassphrase: STELLAR_TESTNET.networkPassphrase,
  })
    .addOperation(
      withdrawOperation({
        stellarAmount: 0n,
        owner: owner.publicKey(),
        index: 0,
        recipient: owner.publicKey(),
        legs: [{ domain: 6, amount: 1_000_000n, maxFee: 156n }],
      }).unwrap(),
    )
    .setTimeout(300)
    .build()
    .toXDR();

describe("withdrawOperation", () => {
  it("encodes a Stellar Leg and EVM Legs for RayController exactly as the Stellar CLI does from RayController's own spec", () => {
    const operation = withdrawOperation({
      stellarAmount: 25_000_000n,
      owner: "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP",
      index: 7,
      recipient: "MAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4AAAAAAAAAAAAA7FUE",
      legs: [
        { domain: 6, amount: 25_000_000n, maxFee: 3250n },
        { domain: 26, amount: 2n ** 127n - 1n, maxFee: 0n },
      ],
    });

    const cliOperation = new Contract(STELLAR_TESTNET.rayController).call(
      "withdraw",
      ...scVals(STELLAR_CLI_BOTH_ARGS),
    );
    expect(operation.isOk() && operation.value.toXDR("base64")).toBe(cliOperation.toXDR("base64"));
  });

  it("encodes a Stellar Leg for RayController exactly as the Stellar CLI does from RayController's own spec", () => {
    const operation = withdrawOperation({
      stellarAmount: 25_000_000n,
      owner: "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP",
      index: 7,
      recipient: "MAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4AAAAAAAAAAAAA7FUE",
      legs: [],
    });

    const cliOperation = new Contract(STELLAR_TESTNET.rayController).call(
      "withdraw",
      ...scVals(STELLAR_CLI_CONTROLLER_ARGS),
    );
    expect(operation.isOk() && operation.value.toXDR("base64")).toBe(cliOperation.toXDR("base64"));
  });
});

describe("withdrawOperation", () => {
  it("refuses an Owner that isn't a Stellar address", () => {
    const result = withdrawOperation({
      stellarAmount: 0n,
      owner: "0xe807138d58d3fdD0fF9Fab6bcf0751bB291878FB",
      index: 0,
      recipient: owner.publicKey(),
      legs: [],
    });

    expect(result.isErr() && result.error._tag).toBe("WithdrawalArgumentError");
  });
});

describe("feeBump", () => {
  it("wraps the Owner's signed transaction unchanged, with Ray's fee account paying", () => {
    const signed = signTransaction(ownersTransaction(), owner).unwrap();

    const result = feeBump(signed, relayer);

    const bumped = result.isOk() ? result.value : undefined;
    expect(bumped?.feeSource).toBe(relayer.publicKey());
    expect(bumped?.innerTransaction.source).toBe(owner.publicKey());
    expect(bumped?.innerTransaction.toXDR()).toBe(signed);
    expect(bumped?.signatures).toHaveLength(1);
    expect(
      relayer.verify(
        bumped?.hash() ?? Buffer.alloc(0),
        bumped?.signatures[0]?.signature ?? Buffer.alloc(0),
      ),
    ).toBe(true);
  });

  it("refuses to wrap a transaction that is already a fee-bump", () => {
    const signed = signTransaction(ownersTransaction(), owner).unwrap();
    const once = feeBump(signed, relayer).unwrap();

    const result = feeBump(once.toXDR(), relayer);

    expect(result.isErr() && result.error._tag).toBe("AlreadyFeeBumpedError");
  });
});

const OTHER = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 3));

const transactionWith = (
  operations: ReadonlyArray<xdr.Operation>,
  options: { readonly timeout?: number; readonly source?: Keypair } = {},
) => {
  const builder = new TransactionBuilder(new Account((options.source ?? owner).publicKey(), "41"), {
    fee: "100",
    networkPassphrase: STELLAR_TESTNET.networkPassphrase,
  });
  operations.forEach((operation) => builder.addOperation(operation));
  return builder.setTimeout(options.timeout ?? 300).build();
};

const withdrawal = (recipient = owner.publicKey()) =>
  withdrawOperation({
    stellarAmount: 0n,
    owner: owner.publicKey(),
    index: 2,
    recipient,
    legs: LEGS,
  }).unwrap();

const stellarWithdrawal = () =>
  withdrawOperation({
    stellarAmount: 25_000_000n,
    owner: owner.publicKey(),
    index: 1,
    recipient: OTHER.publicKey(),
    legs: [],
  }).unwrap();

describe("inspectWithdrawal", () => {
  it("reads the call, the time limit and the hash of the Owner's signed RayController.withdraw with EVM Legs", () => {
    const transaction = transactionWith([withdrawal(OTHER.publicKey())]);
    transaction.sign(owner);

    const inspected = inspectWithdrawal(transaction.toXDR());

    expect(inspected.isOk() && inspected.value).toEqual({
      owner: owner.publicKey(),
      index: 2,
      recipient: OTHER.publicKey(),
      stellarAmount: 0n,
      legs: LEGS,
      expiresAt: Number(transaction.timeBounds?.maxTime),
      hash: Buffer.from(transaction.hash()).toString("hex"),
    });
  });

  it("reads the call, the time limit and the hash of the Owner's signed RayController.withdraw with a Stellar Leg", () => {
    const transaction = transactionWith([stellarWithdrawal()]);
    transaction.sign(owner);

    const inspected = inspectWithdrawal(transaction.toXDR());

    expect(inspected.isOk() && inspected.value).toEqual({
      owner: owner.publicKey(),
      index: 1,
      recipient: OTHER.publicKey(),
      stellarAmount: 25_000_000n,
      legs: [],
      expiresAt: Number(transaction.timeBounds?.maxTime),
      hash: Buffer.from(transaction.hash()).toString("hex"),
    });
  });

  it("refuses the Owner's signed direct RayRouter.withdraw, because every Withdrawal goes through RayController", () => {
    const transaction = transactionWith([
      new Contract(STELLAR_TESTNET.rayRouter).call(
        "withdraw",
        new Address(owner.publicKey()).toScVal(),
        nativeToScVal(2, { type: "u32" }),
        nativeToScVal(owner.publicKey(), { type: "string" }),
        ...scVals(STELLAR_CLI_ROUTER_ARGS.slice(3)),
      ),
    ]);
    transaction.sign(owner);

    const inspected = inspectWithdrawal(transaction.toXDR());

    expect(inspected.isErr() && inspected.error).toMatchObject({
      _tag: "NotAWithdrawalError",
      reason: "this one doesn't call RayController.withdraw",
    });
  });

  it("refuses a RayController.withdraw that the Owner didn't sign", () => {
    const transaction = transactionWith([stellarWithdrawal()]);
    transaction.sign(OTHER);

    const inspected = inspectWithdrawal(transaction.toXDR());

    expect(inspected.isErr() && inspected.error._tag).toBe("NotAWithdrawalError");
  });

  it("refuses another function of RayController", () => {
    const transaction = transactionWith([
      new Contract(STELLAR_TESTNET.rayController).call("deploy"),
    ]);
    transaction.sign(owner);

    const inspected = inspectWithdrawal(transaction.toXDR());

    expect(inspected.isErr() && inspected.error._tag).toBe("NotAWithdrawalError");
  });

  it("refuses a transaction that the Owner didn't sign", () => {
    const transaction = transactionWith([withdrawal()]);
    transaction.sign(OTHER);

    const inspected = inspectWithdrawal(transaction.toXDR());

    expect(inspected.isErr() && inspected.error._tag).toBe("NotAWithdrawalError");
  });

  it("refuses a transaction with no signature", () => {
    const inspected = inspectWithdrawal(transactionWith([withdrawal()]).toXDR());

    expect(inspected.isErr() && inspected.error._tag).toBe("NotAWithdrawalError");
  });

  it("refuses a call to another contract function", () => {
    const transaction = transactionWith([
      new Contract(STELLAR_TESTNET.rayController).call("other"),
    ]);
    transaction.sign(owner);

    const inspected = inspectWithdrawal(transaction.toXDR());

    expect(inspected.isErr() && inspected.error._tag).toBe("NotAWithdrawalError");
  });

  it("refuses a call to another contract", () => {
    const transaction = transactionWith([new Contract(STELLAR_TESTNET.usdc).call("withdraw")]);
    transaction.sign(owner);

    const inspected = inspectWithdrawal(transaction.toXDR());

    expect(inspected.isErr() && inspected.error._tag).toBe("NotAWithdrawalError");
  });

  it("refuses a transaction with a second operation, because Ray would pay for it too", () => {
    const transaction = transactionWith([withdrawal(), withdrawal()]);
    transaction.sign(owner);

    const inspected = inspectWithdrawal(transaction.toXDR());

    expect(inspected.isErr() && inspected.error._tag).toBe("NotAWithdrawalError");
  });

  it("refuses a withdrawal for another Owner than the transaction's source", () => {
    const transaction = transactionWith([withdrawal()], { source: OTHER });
    transaction.sign(OTHER);

    const inspected = inspectWithdrawal(transaction.toXDR());

    expect(inspected.isErr() && inspected.error._tag).toBe("NotAWithdrawalError");
  });

  it("refuses a transaction with no time limit", () => {
    const transaction = transactionWith([withdrawal()], { timeout: 0 });
    transaction.sign(owner);

    const inspected = inspectWithdrawal(transaction.toXDR());

    expect(inspected.isErr() && inspected.error._tag).toBe("NotAWithdrawalError");
  });

  it("refuses a fee-bump transaction and text that isn't XDR", () => {
    const transaction = transactionWith([withdrawal()]);
    transaction.sign(owner);
    const bumped = feeBump(transaction.toXDR(), relayer).unwrap().toXDR();

    expect(inspectWithdrawal(bumped).isErr()).toBe(true);
    const garbage = inspectWithdrawal("not xdr");
    expect(garbage.isErr() && garbage.error._tag).toBe("TransactionXdrError");
  });
});
