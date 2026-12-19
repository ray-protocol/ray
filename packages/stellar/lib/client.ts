import type { AttestedMessage } from "@rayprotocol/core/cctp";
import { STELLAR_TESTNET } from "@rayprotocol/core/chains";
import {
  AlreadyFeeBumpedError,
  FeeBumpError,
  NotAWithdrawalError,
  StellarRpcError,
  StellarTransactionError,
  TransactionXdrError,
  WithdrawalArgumentError,
  WithdrawalSimulationError,
} from "@rayprotocol/core/withdrawals";
import type {
  InspectedWithdrawal,
  Landed,
  StellarClient,
  StellarLeg,
  TransactionSigner,
  WithdrawCall,
} from "@rayprotocol/core/withdrawals";
import type { FeeBumpTransaction, Transaction } from "@stellar/stellar-sdk";
import {
  Address,
  Asset,
  BASE_FEE,
  Contract,
  Keypair,
  MuxedAccount,
  StrKey,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { Result, TaggedError } from "better-result";
import { hexToBytes } from "viem";

export type StellarRpc = Pick<
  rpc.Server,
  | "getAccount"
  | "getAccountEntry"
  | "getAssetBalance"
  | "getTransaction"
  | "prepareTransaction"
  | "sendTransaction"
  | "pollTransaction"
  | "simulateTransaction"
>;

export class StellarKeyError extends TaggedError("StellarKeyError")<{
  name: string;
  message: string;
  cause: unknown;
}> {
  constructor(args: Readonly<{ name: string; cause: unknown }>) {
    super({ ...args, message: `${args.name} isn't a Stellar secret key (S…)` });
  }
}

export type StellarClientOptions = {
  readonly feeSourceSecret: string;
  readonly rpcUrl?: string;
  readonly sleep: (ms: number) => Promise<void>;
};

export type StellarSigner = { readonly publicKey: string; readonly sign: TransactionSigner };

const QUOTE_SECONDS = 300;
const POLL_ATTEMPTS = 60;
const RESEND_ATTEMPTS = 5;
const RESEND_AFTER_MS = 2000;
const USDC = new Asset("USDC", STELLAR_TESTNET.usdcIssuer);

export function withdrawOperation(
  withdrawal: WithdrawCall,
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

function legScVal({ domain, amount, maxFee }: StellarLeg): xdr.ScVal {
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

function buildWithdrawal(
  server: StellarRpc,
  withdrawal: WithdrawCall,
  expiresAt: number,
): Promise<Result<Transaction, StellarRpcError | WithdrawalArgumentError>> {
  return Result.gen(async function* () {
    const operation = yield* withdrawOperation(withdrawal);
    const prepared = yield* Result.await(prepare(server, withdrawal.owner, operation, expiresAt));
    return Result.ok(prepared);
  });
}

const isLeg = (value: unknown): value is { amount: bigint; domain: number; max_fee: bigint } =>
  typeof value === "object" &&
  value !== null &&
  "amount" in value &&
  typeof value.amount === "bigint" &&
  "domain" in value &&
  typeof value.domain === "number" &&
  "max_fee" in value &&
  typeof value.max_fee === "bigint";

const refused = (reason: string) => Result.err(new NotAWithdrawalError({ reason }));

function parseSigned(
  signedXdr: string,
): Result<Transaction, TransactionXdrError | NotAWithdrawalError> {
  return Result.try({
    try: () => TransactionBuilder.fromXDR(signedXdr, STELLAR_TESTNET.networkPassphrase),
    catch: (cause) =>
      new TransactionXdrError({
        message: `The signed transaction isn't valid Stellar testnet XDR: ${String(cause)}`,
        cause,
      }),
  }).andThen((parsed) =>
    "innerTransaction" in parsed
      ? refused("this one is a fee-bump transaction")
      : Result.ok(parsed),
  );
}

function withdrawArguments(transaction: Transaction): Result<WithdrawCall, NotAWithdrawalError> {
  const [operation, ...others] = transaction.operations;
  if (operation === undefined || others.length > 0) {
    return refused("it must hold exactly one operation");
  }
  if (operation.type !== "invokeHostFunction" || operation.source !== undefined) {
    return refused("its operation isn't a contract call from the Owner");
  }
  const { func } = operation;
  if (
    func.type !== "hostFunctionTypeInvokeContract" ||
    Address.fromScAddress(func.value.contractAddress).toString() !== STELLAR_TESTNET.rayRouter ||
    func.value.functionName.toString() !== "withdraw"
  ) {
    return refused("this one doesn't call RayRouter.withdraw");
  }
  return withdrawCallFrom(func.value.args);
}

function withdrawCallFrom(
  args: ReadonlyArray<xdr.ScVal>,
): Result<WithdrawCall, NotAWithdrawalError> {
  const [ownerArg, indexArg, recipientArg, legsArg, ...extra] = args;
  if (
    ownerArg === undefined ||
    indexArg === undefined ||
    recipientArg === undefined ||
    legsArg === undefined ||
    extra.length > 0
  ) {
    return refused("it doesn't have the four arguments RayRouter.withdraw takes");
  }
  const owner: unknown = scValToNative(ownerArg);
  const index: unknown = scValToNative(indexArg);
  const recipient: unknown = scValToNative(recipientArg);
  const legs: unknown = scValToNative(legsArg);
  if (
    typeof owner !== "string" ||
    typeof index !== "number" ||
    typeof recipient !== "string" ||
    !Array.isArray(legs) ||
    !legs.every(isLeg)
  ) {
    return refused("its arguments aren't the ones RayRouter.withdraw takes");
  }
  return Result.ok({
    owner,
    index,
    recipient,
    legs: legs.map(({ amount, domain, max_fee: maxFee }) => ({ domain, amount, maxFee })),
  });
}

const signedBy = (transaction: Transaction, account: string): boolean => {
  const key = Keypair.fromPublicKey(account);
  return transaction.signatures.some((signature) =>
    key.verify(transaction.hash(), signature.signature),
  );
};

export function inspectWithdrawal(
  signedXdr: string,
): Result<InspectedWithdrawal, TransactionXdrError | NotAWithdrawalError> {
  return parseSigned(signedXdr).andThen((transaction) =>
    withdrawArguments(transaction).andThen((call) => {
      const maxTime = Number(transaction.timeBounds?.maxTime ?? 0);
      if (transaction.source !== call.owner) {
        return refused("the Owner must be the transaction's source account");
      }
      if (maxTime === 0) {
        return refused("the transaction has no time limit");
      }
      if (!signedBy(transaction, call.owner)) {
        return refused("the Owner didn't sign this transaction");
      }
      return Result.ok({
        ...call,
        expiresAt: maxTime,
        hash: Buffer.from(transaction.hash()).toString("hex"),
      });
    }),
  );
}

async function simulateWithdrawal(
  server: StellarRpc,
  signedXdr: string,
): Promise<Result<void, StellarRpcError | WithdrawalSimulationError | TransactionXdrError>> {
  const parsed = parseSigned(signedXdr).mapError((error) =>
    error._tag === "NotAWithdrawalError"
      ? new TransactionXdrError({ message: error.message, cause: error })
      : error,
  );
  return parsed.andThenAsync(async (transaction) =>
    (await call("simulateTransaction", () => server.simulateTransaction(transaction))).andThen(
      (simulated) =>
        rpc.Api.isSimulationError(simulated)
          ? Result.err(
              new WithdrawalSimulationError({
                owner: transaction.source,
                message: `RayRouter would refuse this withdrawal: ${simulated.error}`,
              }),
            )
          : Result.ok(undefined),
    ),
  );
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

function findTransaction(
  server: StellarRpc,
  hash: string,
): Promise<Result<Landed | undefined, StellarRpcError | StellarTransactionError>> {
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

function submit(
  server: StellarRpc,
  sleep: (ms: number) => Promise<void>,
  transaction: Transaction | FeeBumpTransaction,
): Promise<Result<Landed, StellarRpcError | StellarTransactionError>> {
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

function mintAndForward(
  server: StellarRpc,
  sleep: (ms: number) => Promise<void>,
  feeSource: Keypair,
  burn: AttestedMessage,
): Promise<Result<Landed, StellarRpcError | StellarTransactionError>> {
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
    const minted = yield* Result.await(submit(server, sleep, prepared));
    return Result.ok(minted);
  });
}

async function xlmBalance(
  server: StellarRpc,
  account: string,
): Promise<Result<bigint, StellarRpcError>> {
  return (await call("getAccountEntry", () => server.getAccountEntry(account))).map(
    (entry) => entry.balance,
  );
}

async function usdcBalance(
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
  expiresAt?: number,
): Promise<Result<Transaction, StellarRpcError>> {
  return Result.gen(async function* () {
    const account = yield* Result.await(call("getAccount", () => server.getAccount(source)));
    const builder = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: STELLAR_TESTNET.networkPassphrase,
    }).addOperation(operation);
    const unsigned = (
      expiresAt === undefined
        ? builder.setTimeout(QUOTE_SECONDS)
        : builder.setTimebounds(0, expiresAt)
    ).build();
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

function keypair(name: string, secret: string): Result<Keypair, StellarKeyError> {
  return Result.try({
    try: () => Keypair.fromSecret(secret),
    catch: (cause) => new StellarKeyError({ name, cause }),
  });
}

export function stellarSigner(
  name: string,
  secret: string,
): Result<StellarSigner, StellarKeyError> {
  return keypair(name, secret).map((signer) => ({
    publicKey: signer.publicKey(),
    sign: (transactionXdr) => signTransaction(transactionXdr, signer),
  }));
}

export function createStellarClient(
  { feeSourceSecret, rpcUrl = STELLAR_TESTNET.rpcUrl, sleep }: StellarClientOptions,
  server: StellarRpc = new rpc.Server(rpcUrl),
): Result<StellarClient, StellarKeyError> {
  return keypair("RELAYER_STELLAR_SECRET", feeSourceSecret).map((feeSource) => {
    let queue: Promise<unknown> = Promise.resolve();
    const oneAtATime = <T>(task: () => Promise<T>): Promise<T> => {
      const run = queue.then(task, task);
      queue = run.catch(() => undefined);
      return run;
    };
    return {
      feeSource: feeSource.publicKey(),
      buildWithdrawal: async (call, expiresAt) =>
        (await buildWithdrawal(server, call, expiresAt)).map((transaction) => transaction.toXDR()),
      inspectWithdrawal,
      simulateWithdrawal: (signedXdr) => simulateWithdrawal(server, signedXdr),
      feeBump: (signedXdr) =>
        feeBump(signedXdr, feeSource).map((bumped) => ({
          xdr: bumped.toXDR(),
          hash: Buffer.from(bumped.hash()).toString("hex"),
        })),
      findTransaction: (hash) => findTransaction(server, hash),
      submit: (transactionXdr) =>
        Result.try({
          try: () => TransactionBuilder.fromXDR(transactionXdr, STELLAR_TESTNET.networkPassphrase),
          catch: (cause) =>
            new StellarTransactionError({
              hash: "",
              status: "MALFORMED",
              message: `The saved transaction isn't Stellar testnet XDR: ${String(cause)}`,
            }),
        }).andThenAsync((transaction) => submit(server, sleep, transaction)),
      mintAndForward: (burn) => oneAtATime(() => mintAndForward(server, sleep, feeSource, burn)),
      xlmBalance: (account) => xlmBalance(server, account),
      usdcBalance: (address) => usdcBalance(server, address),
    };
  });
}
