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
import type { AttestedMessage } from "../cctp/iris.ts";
import { STELLAR_TESTNET } from "../testnet.ts";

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
  | "getTransaction"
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

export class WithdrawalArgumentError extends TaggedError("WithdrawalArgumentError")<{
  owner: string;
  index: number;
  message: string;
  cause: unknown;
}> {}

export class TransactionXdrError extends TaggedError("TransactionXdrError")<{
  message: string;
  cause: unknown;
}> {}

export class AlreadyFeeBumpedError extends TaggedError("AlreadyFeeBumpedError")<{
  hash: string;
  message: string;
}> {}

export class FeeBumpError extends TaggedError("FeeBumpError")<{
  feeSource: string;
  message: string;
  cause: unknown;
}> {}

const QUOTE_SECONDS = 300;
const POLL_ATTEMPTS = 60;
const RESEND_ATTEMPTS = 5;
const RESEND_AFTER_MS = 2000;
const USDC = new Asset("USDC", STELLAR_TESTNET.usdcIssuer);

export function withdrawOperation(
  withdrawal: Withdrawal,
): Result<xdr.Operation, WithdrawalArgumentError> {
  const { owner, index, recipient, legs } = withdrawal;
  return Result.try({
    try: () =>
      new Contract(STELLAR_TESTNET.rayRouter).call(
        "withdraw",
        Address.fromString(owner).toScVal(),
        nativeToScVal(index, { type: "u32" }),
        nativeToScVal(recipient, { type: "string" }),
        xdr.ScVal.scvVec(legs.map(legScVal)),
      ),
    catch: (cause) =>
      new WithdrawalArgumentError({
        owner,
        index,
        message: `The Withdrawal for ${owner} #${index} can't be encoded for RayRouter: ${String(cause)}`,
        cause,
      }),
  });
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

export function buildWithdrawal(
  server: StellarRpc,
  withdrawal: Withdrawal,
): Promise<Result<Transaction, StellarRpcError | WithdrawalArgumentError>> {
  return Result.gen(async function* () {
    const operation = yield* withdrawOperation(withdrawal);
    const prepared = yield* Result.await(prepare(server, withdrawal.owner, operation));
    return Result.ok(prepared);
  });
}

export function signTransaction(
  transactionXdr: string,
  keypair: Keypair,
): Result<string, TransactionXdrError> {
  return Result.try({
    try: () => {
      const transaction = TransactionBuilder.fromXdr(
        transactionXdr,
        STELLAR_TESTNET.networkPassphrase,
      );
      transaction.sign(keypair);
      return transaction.toXDR();
    },
    catch: (cause) =>
      new TransactionXdrError({
        message: `The transaction to sign isn't a Stellar testnet transaction: ${String(cause)}`,
        cause,
      }),
  });
}

export function feeBump(
  signedXdr: string,
  feeSource: Keypair,
): Result<FeeBumpTransaction, TransactionXdrError | AlreadyFeeBumpedError | FeeBumpError> {
  return Result.gen(function* () {
    const inner = yield* Result.try({
      try: () => TransactionBuilder.fromXdr(signedXdr, STELLAR_TESTNET.networkPassphrase),
      catch: (cause) =>
        new TransactionXdrError({
          message: `The Owner's signed transaction isn't valid Stellar testnet XDR: ${String(cause)}`,
          cause,
        }),
    });
    if ("innerTransaction" in inner) {
      return Result.err(
        new AlreadyFeeBumpedError({
          hash: Buffer.from(inner.hash()).toString("hex"),
          message: `Transaction ${Buffer.from(inner.hash()).toString("hex")} is already a fee-bump transaction, so Ray can't wrap it again`,
        }),
      );
    }
    const bumped = yield* Result.try({
      try: () => {
        const transaction = TransactionBuilder.buildFeeBumpTransaction(
          feeSource,
          BASE_FEE,
          inner,
          STELLAR_TESTNET.networkPassphrase,
        );
        transaction.sign(feeSource);
        return transaction;
      },
      catch: (cause) =>
        new FeeBumpError({
          feeSource: feeSource.publicKey(),
          message: `Ray's fee account ${feeSource.publicKey()} couldn't fee-bump the Owner's transaction: ${String(cause)}`,
          cause,
        }),
    });
    return Result.ok(bumped);
  });
}

export function findTransaction(
  server: StellarRpc,
  hash: string,
): Promise<Result<Submitted | undefined, StellarRpcError | StellarTransactionError>> {
  return Result.gen(async function* () {
    const found = yield* Result.await(call("getTransaction", () => server.getTransaction(hash)));
    if (found.status === rpc.Api.GetTransactionStatus.NOT_FOUND) {
      return Result.ok(undefined);
    }
    if (found.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
      return Result.err(failedOnChain(hash, found.status));
    }
    return Result.ok({ hash, ledger: found.ledger });
  });
}

export function submit(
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
          message: `Stellar refused ${sent.hash} with ${sent.status} (${sent.errorResult?.toXDR("base64") ?? "no result"}). Nothing was applied`,
        }),
      );
    }
    const confirmed = yield* Result.await(
      call("pollTransaction", () => server.pollTransaction(sent.hash, { attempts: POLL_ATTEMPTS })),
    );
    if (confirmed.status !== rpc.Api.GetTransactionStatus.SUCCESS) {
      return Result.err(failedOnChain(sent.hash, confirmed.status));
    }
    return Result.ok({ hash: sent.hash, ledger: confirmed.ledger });
  });
}

export function mintAndForward(
  server: StellarRpc,
  feeSource: Keypair,
  burn: AttestedMessage,
): Promise<Result<Submitted, StellarRpcError | StellarTransactionError>> {
  return Result.gen(async function* () {
    const prepared = yield* Result.await(
      prepare(
        server,
        feeSource.publicKey(),
        new Contract(STELLAR_TESTNET.cctpForwarder).call(
          "mint_and_forward",
          xdr.ScVal.scvBytes(Buffer.from(hexToBytes(burn.message))),
          xdr.ScVal.scvBytes(Buffer.from(hexToBytes(burn.attestation))),
        ),
      ),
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

function prepare(
  server: StellarRpc,
  source: string,
  operation: xdr.Operation,
): Promise<Result<Transaction, StellarRpcError>> {
  return Result.gen(async function* () {
    const account = yield* Result.await(call("getAccount", () => server.getAccount(source)));
    const unsigned = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: STELLAR_TESTNET.networkPassphrase,
    })
      .addOperation(operation)
      .setTimeout(QUOTE_SECONDS)
      .build();
    const prepared = yield* Result.await(
      call("prepareTransaction", () => server.prepareTransaction(unsigned)),
    );
    return Result.ok(prepared);
  });
}

function failedOnChain(hash: string, status: string): StellarTransactionError {
  return new StellarTransactionError({
    hash,
    status,
    message: `Stellar transaction ${hash} ended ${status}. Look it up on an explorer before sending it again`,
  });
}

function call<T>(operation: string, run: () => Promise<T>): Promise<Result<T, StellarRpcError>> {
  return Result.tryPromise({
    try: run,
    catch: (cause) =>
      new StellarRpcError({
        operation,
        message: `Stellar RPC ${operation} failed: ${cause instanceof Error ? cause.message : String(cause)}. A simulation failure means nothing was sent; a network failure is safe to retry`,
        cause,
      }),
  });
}
