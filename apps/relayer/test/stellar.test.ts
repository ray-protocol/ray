import { describe, expect, it } from "vite-plus/test";
import { Account, Contract, Keypair, TransactionBuilder, xdr } from "@stellar/stellar-sdk";
import { feeBump, signTransaction, withdrawOperation } from "../src/stellar/transactions.ts";
import { STELLAR_TESTNET } from "../src/testnet.ts";

const owner = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 1));
const relayer = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 2));

const STELLAR_CLI_ARGS = [
  "AAAAEgAAAAAAAAAAI+DT5Jq8nlChWXieslO3Yt+OmADwoBH53UDCrsLhEcA=",
  "AAAAAwAAAAc=",
  "AAAADgAAAEVNQVI2QlU3RVRLNko0VUZCTEY0SjVNU1RXNVJON0RVWUFEWUtBRVBaM1ZBTUZMV0M0RUk0QUFBQUFBQUFBQUFBQTdGVUUAAAA=",
  "AAAAEAAAAAEAAAACAAAAEQAAAAEAAAADAAAADwAAAAZhbW91bnQAAAAAAAoAAAAAAAAAAAAAAAABfXhAAAAADwAAAAZkb21haW4AAAAAAAMAAAAGAAAADwAAAAdtYXhfZmVlAAAAAAoAAAAAAAAAAAAAAAAAAAyyAAAAEQAAAAEAAAADAAAADwAAAAZhbW91bnQAAAAAAAp/////////////////////AAAADwAAAAZkb21haW4AAAAAAAMAAAAaAAAADwAAAAdtYXhfZmVlAAAAAAoAAAAAAAAAAAAAAAAAAAAA",
];

const ownersTransaction = () =>
  new TransactionBuilder(new Account(owner.publicKey(), "41"), {
    fee: "100",
    networkPassphrase: STELLAR_TESTNET.networkPassphrase,
  })
    .addOperation(
      withdrawOperation({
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
  it("encodes the arguments exactly as the Stellar CLI does from RayRouter's own spec", () => {
    const operation = withdrawOperation({
      owner: "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP",
      index: 7,
      recipient: "MAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4AAAAAAAAAAAAA7FUE",
      legs: [
        { domain: 6, amount: 25_000_000n, maxFee: 3250n },
        { domain: 26, amount: 2n ** 127n - 1n, maxFee: 0n },
      ],
    });

    const cliOperation = new Contract(STELLAR_TESTNET.rayRouter).call(
      "withdraw",
      ...STELLAR_CLI_ARGS.map((arg) => xdr.ScVal.fromXDR(arg, "base64")),
    );
    expect(operation.isOk() && operation.value.toXDR("base64")).toBe(cliOperation.toXDR("base64"));
  });
});

describe("withdrawOperation", () => {
  it("refuses an Owner that isn't a Stellar address", () => {
    const result = withdrawOperation({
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
