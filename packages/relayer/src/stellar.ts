import { setTimeout as sleep } from "node:timers/promises";
import type { FeeBumpTransaction, Keypair, Transaction } from "@stellar/stellar-sdk";
import {
  Address,
  Asset,
  BASE_FEE,
  Contract,
  MuxedAccount,
  StrKey,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import { Result, TaggedError } from "better-result";
import { hexToBytes } from "viem";
import type { AttestedMessage } from "./iris.ts";
import { STELLAR_TESTNET } from "./testnet.ts";

export type Leg = { readonly domain: number; readonly amount: bigint; readonly maxFee: bigint };

export type Withdrawal = {
  readonly owner: string;
  readonly index: number;
  readonly recipient: string;
  readonly legs: ReadonlyArray<Leg>;
};

export type Submitted = { readonly hash: string; readonly ledger: number };

export type StellarRpc = Pick<
  rpc.Server,
  | "getAccount"
  | "getAccountEntry"
  | "getAssetBalance"
  | "prepareTransaction"
  | "sendTransaction"
  | "pollTransaction"
>;

export class StellarRpcError extends TaggedError("StellarRpcError")<{
  operation: string;
  message: string;
  cause: unknown;
}> {}

export class StellarTransactionError extends TaggedError("StellarTransactionError")<{
  hash: string;
  status: string;
  message: string;
}> {}

export class FeeBumpError extends TaggedError("FeeBumpError")<{
  message: string;
  cause: unknown;
}> {}

const QUOTE_SECONDS = 300;
const POLL_ATTEMPTS = 60;
const RESEND_ATTEMPTS = 5;
const RESEND_AFTER_MS = 2000;
const USDC = new Asset("USDC", STELLAR_TESTNET.usdcIssuer);

export function withdrawOperation({ owner, index, recipient, legs }: Withdrawal): xdr.Operation {
  return new Contract(STELLAR_TESTNET.rayRouter).call(
    "withdraw",
    Address.fromString(owner).toScVal(),
    nativeToScVal(index, { type: "u32" }),
    nativeToScVal(recipient, { type: "string" }),
    xdr.ScVal.scvVec(legs.map(legScVal)),
  );
}

function legScVal({ domain, amount, maxFee }: Leg): xdr.ScVal {
  return xdr.ScVal.scvMap([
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
}

export async function buildWithdrawal(
  server: StellarRpc,
  withdrawal: Withdrawal,
): Promise<Result<Transaction, StellarRpcError>> {
  return Result.gen(async function* () {
    const account = yield* Result.await(
      call("getAccount", () => server.getAccount(withdrawal.owner)),
    );
    const unsigned = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: STELLAR_TESTNET.networkPassphrase,
    })
      .addOperation(withdrawOperation(withdrawal))
      .setTimeout(QUOTE_SECONDS)
      .build();
    const prepared = yield* Result.await(
      call("prepareTransaction", () => server.prepareTransaction(unsigned)),
    );
    return Result.ok(prepared);
  });
}

export function signTransaction(transactionXdr: string, signer: Keypair): string {
  const transaction = TransactionBuilder.fromXdr(transactionXdr, STELLAR_TESTNET.networkPassphrase);
  transaction.sign(signer);
  return transaction.toXDR();
}

export function feeBump(
  signedXdr: string,
  feeSource: Keypair,
): Result<FeeBumpTransaction, FeeBumpError> {
  const failed = (cause: unknown) =>
    new FeeBumpError({
      message: `Ray's fee account couldn't wrap the Owner's transaction in a fee-bump transaction: ${String(cause)}`,
      cause,
    });
  return Result.try({
    try: () => TransactionBuilder.fromXdr(signedXdr, STELLAR_TESTNET.networkPassphrase),
    catch: failed,
  }).andThen((inner) =>
    !("innerTransaction" in inner)
      ? Result.try({
          try: () => {
            const bumped = TransactionBuilder.buildFeeBumpTransaction(
              feeSource,
              BASE_FEE,
              inner,
              STELLAR_TESTNET.networkPassphrase,
            );
            bumped.sign(feeSource);
            return bumped;
          },
          catch: failed,
        })
      : Result.err(failed("it is already a fee-bump transaction")),
  );
}

export async function submit(
  server: StellarRpc,
  transaction: Transaction | FeeBumpTransaction,
): Promise<Result<Submitted, StellarRpcError | StellarTransactionError>> {
  return Result.gen(async function* () {
    let sent = yield* Result.await(
      call("sendTransaction", () => server.sendTransaction(transaction)),
    );
    for (let i = 0; sent.status === "TRY_AGAIN_LATER" && i < RESEND_ATTEMPTS; i++) {
      await sleep(RESEND_AFTER_MS);
      sent = yield* Result.await(
        call("sendTransaction", () => server.sendTransaction(transaction)),
      );
    }
    if (sent.status === "ERROR" || sent.status === "TRY_AGAIN_LATER") {
      return Result.err(
        new StellarTransactionError({
          hash: sent.hash,
          status: sent.status,
          message: `Stellar refused ${sent.hash} with ${sent.status}: ${sent.errorResult?.toXDR("base64") ?? "no result"}`,
        }),
      );
    }
    const got = yield* Result.await(
      call("pollTransaction", () => server.pollTransaction(sent.hash, { attempts: POLL_ATTEMPTS })),
    );
    if (got.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
      return Result.err(
        new StellarTransactionError({
          hash: sent.hash,
          status: got.status,
          message: `Stellar transaction ${sent.hash} ended ${got.status}. Look it up before sending it again`,
        }),
      );
    }
    return Result.ok({ hash: sent.hash, ledger: got.ledger });
  });
}

export async function mintAndForward(
  server: StellarRpc,
  feeSource: Keypair,
  burn: AttestedMessage,
): Promise<Result<Submitted, StellarRpcError | StellarTransactionError>> {
  return Result.gen(async function* () {
    const account = yield* Result.await(
      call("getAccount", () => server.getAccount(feeSource.publicKey())),
    );
    const unsigned = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: STELLAR_TESTNET.networkPassphrase,
    })
      .addOperation(
        new Contract(STELLAR_TESTNET.cctpForwarder).call(
          "mint_and_forward",
          xdr.ScVal.scvBytes(Buffer.from(hexToBytes(burn.message))),
          xdr.ScVal.scvBytes(Buffer.from(hexToBytes(burn.attestation))),
        ),
      )
      .setTimeout(QUOTE_SECONDS)
      .build();
    const prepared = yield* Result.await(
      call("prepareTransaction", () => server.prepareTransaction(unsigned)),
    );
    prepared.sign(feeSource);
    const minted = yield* Result.await(submit(server, prepared));
    return Result.ok(minted);
  });
}

export async function xlmBalance(
  server: StellarRpc,
  account: string,
): Promise<Result<bigint, StellarRpcError>> {
  return (await call("getAccountEntry", () => server.getAccountEntry(account))).map(
    (entry) => entry.balance,
  );
}

export async function usdcBalance(
  server: StellarRpc,
  address: string,
): Promise<Result<bigint | undefined, StellarRpcError>> {
  const holder = StrKey.isValidMed25519PublicKey(address)
    ? MuxedAccount.fromAddress(address, "0").baseAccount().accountId()
    : address;
  return (
    await call("getAssetBalance", () =>
      server.getAssetBalance(holder, USDC, STELLAR_TESTNET.networkPassphrase),
    )
  ).map((balance) =>
    balance.balanceEntry === undefined ? undefined : BigInt(balance.balanceEntry.amount),
  );
}

function call<T>(operation: string, run: () => Promise<T>): Promise<Result<T, StellarRpcError>> {
  return Result.tryPromise({
    try: run,
    catch: (cause) =>
      new StellarRpcError({
        operation,
        message: `Stellar RPC ${operation} failed: ${cause instanceof Error ? cause.message : String(cause)}`,
        cause,
      }),
  });
}
