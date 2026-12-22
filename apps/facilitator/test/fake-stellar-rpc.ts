import {
  Keypair,
  SorobanDataBuilder,
  StrKey,
  TransactionBuilder,
  hash,
  nativeToScVal,
  xdr,
} from "@stellar/stellar-sdk";

const NETWORK_PASSPHRASE = "Test SDF Network ; September 2015";
const PROTOCOL_VERSION = 23;
const ZERO_HASH = Buffer.alloc(32);

export type FakeStellarRpcOptions = {
  readonly url: string;
  readonly usdc: string;
  readonly usdcAsset: string;
  readonly latestLedger: number;
  readonly settledLedger: number;
  readonly settledAt: number;
  readonly minResourceFee: number;
};

export type FakeStellarRpc = {
  readonly fetch: typeof globalThis.fetch;
  readonly sent: () => ReadonlyArray<string>;
};

type RpcCall =
  | { readonly method: "getLatestLedger" }
  | { readonly method: "simulateTransaction"; readonly transaction: string }
  | { readonly method: "getLedgerEntries"; readonly key: string }
  | { readonly method: "sendTransaction"; readonly transaction: string }
  | { readonly method: "getTransaction"; readonly hash: string };

type RpcRequest = { readonly id: number; readonly call: RpcCall | undefined };

function callOf(method: unknown, params: unknown): RpcCall | undefined {
  const fields = typeof params === "object" && params !== null ? params : {};
  if (method === "getLatestLedger") {
    return { method };
  }
  if (
    (method === "simulateTransaction" || method === "sendTransaction") &&
    "transaction" in fields &&
    typeof fields.transaction === "string"
  ) {
    return { method, transaction: fields.transaction };
  }
  if (method === "getTransaction" && "hash" in fields && typeof fields.hash === "string") {
    return { method, hash: fields.hash };
  }
  if (method === "getLedgerEntries" && "keys" in fields && Array.isArray(fields.keys)) {
    const key: unknown = fields.keys.at(0);
    return typeof key === "string" ? { method, key } : undefined;
  }
  return undefined;
}

function requestOf(body: unknown): RpcRequest {
  if (typeof body !== "object" || body === null) {
    return { id: 0, call: undefined };
  }
  const id = "id" in body && typeof body.id === "number" ? body.id : 0;
  return {
    id,
    call: callOf("method" in body ? body.method : undefined, "params" in body ? body.params : {}),
  };
}

function latestLedger(sequence: number, closeTime: number) {
  const header = new xdr.LedgerHeader({
    ledgerVersion: PROTOCOL_VERSION,
    previousLedgerHash: ZERO_HASH,
    scpValue: new xdr.StellarValue({
      txSetHash: ZERO_HASH,
      closeTime: xdr.Uint64.fromString(String(closeTime)),
      upgrades: [],
      ext: xdr.StellarValueExt.stellarValueBasic(),
    }),
    txSetResultHash: ZERO_HASH,
    bucketListHash: ZERO_HASH,
    ledgerSeq: sequence,
    totalCoins: xdr.Int64.fromString("0"),
    feePool: xdr.Int64.fromString("0"),
    inflationSeq: 0,
    idPool: xdr.Uint64.fromString("0"),
    baseFee: 100,
    baseReserve: 5_000_000,
    maxTxSetSize: 100,
    skipList: [ZERO_HASH, ZERO_HASH, ZERO_HASH, ZERO_HASH],
    ext: xdr.LedgerHeaderExt.v0(),
  });
  const meta = xdr.LedgerCloseMeta.v0(
    new xdr.LedgerCloseMetaV0({
      ledgerHeader: new xdr.LedgerHeaderHistoryEntry({
        hash: ZERO_HASH,
        header,
        ext: xdr.LedgerHeaderHistoryEntryExt.v0(),
      }),
      txSet: new xdr.TransactionSet({ previousLedgerHash: ZERO_HASH, txs: [] }),
      txProcessing: [],
      upgradesProcessing: [],
      scpInfo: [],
    }),
  );
  return {
    id: Buffer.from(hash(header.toXDR())).toString("hex"),
    sequence,
    protocolVersion: PROTOCOL_VERSION,
    closeTime: String(closeTime),
    headerXdr: header.toXDR("base64"),
    metadataXdr: meta.toXDR("base64"),
  };
}

function simulation(
  { usdc, usdcAsset, latestLedger: ledger, minResourceFee }: FakeStellarRpcOptions,
  envelope: string,
) {
  const transaction = TransactionBuilder.fromXDR(envelope, NETWORK_PASSPHRASE);
  const [operation] = "innerTransaction" in transaction ? [] : transaction.operations;
  if (operation?.type !== "invokeHostFunction") {
    return undefined;
  }
  const { func } = operation;
  if (func.type !== "hostFunctionTypeInvokeContract") {
    return undefined;
  }
  const [from, to, amount] = func.value.args;
  if (from?.type !== "scvAddress" || to === undefined || amount === undefined) {
    return undefined;
  }
  const auth = new xdr.SorobanAuthorizationEntry({
    credentials: xdr.SorobanCredentials.sorobanCredentialsAddress(
      new xdr.SorobanAddressCredentials({
        address: from.address,
        nonce: xdr.Int64.fromString("7"),
        signatureExpirationLedger: 0,
        signature: xdr.ScVal.scvVoid(),
      }),
    ),
    rootInvocation: new xdr.SorobanAuthorizedInvocation({
      function: xdr.SorobanAuthorizedFunction.sorobanAuthorizedFunctionTypeContractFn(func.value),
      subInvocations: [],
    }),
  });
  const transfer = new xdr.DiagnosticEvent({
    inSuccessfulContractCall: true,
    event: new xdr.ContractEvent({
      ext: xdr.ExtensionPoint.v0(),
      contractId: xdr.ContractId.fromXdrObject(StrKey.decodeContract(usdc)),
      type: xdr.ContractEventType.contract,
      body: xdr.ContractEventBody.v0(
        new xdr.ContractEventV0({
          topics: [
            nativeToScVal("transfer", { type: "symbol" }),
            from,
            to,
            nativeToScVal(usdcAsset),
          ],
          data: amount,
        }),
      ),
    }),
  });
  return {
    latestLedger: ledger,
    minResourceFee: String(minResourceFee),
    transactionData: new SorobanDataBuilder()
      .setResourceFee(minResourceFee)
      .build()
      .toXDR("base64"),
    events: [transfer.toXDR("base64")],
    results: [{ auth: [auth.toXDR("base64")], xdr: xdr.ScVal.scvVoid().toXDR("base64") }],
  };
}

function accountEntry(account: string): xdr.LedgerEntryData {
  return xdr.LedgerEntryData.account(
    new xdr.AccountEntry({
      accountId: Keypair.fromPublicKey(account).xdrAccountId(),
      balance: xdr.Int64.fromString("100000000000"),
      seqNum: xdr.Int64.fromString("4100000000"),
      numSubEntries: 0,
      inflationDest: null,
      flags: 0,
      homeDomain: "",
      thresholds: Buffer.from([1, 0, 0, 0]),
      signers: [],
      ext: xdr.AccountEntryExt.v0(),
    }),
  );
}

const SUCCESS_RESULT = new xdr.TransactionResult({
  feeCharged: xdr.Int64.fromString("11400"),
  result: xdr.TransactionResultResult.txSuccess([]),
  ext: xdr.TransactionResultExt.v0(),
}).toXDR("base64");

const EMPTY_META = xdr.TransactionMeta.operations([]).toXDR("base64");

export function fakeStellarRpc(options: FakeStellarRpcOptions): FakeStellarRpc {
  const sent = new Map<string, string>();
  const latest = latestLedger(options.latestLedger, options.settledAt);
  const window = {
    latestLedger: options.latestLedger,
    latestLedgerCloseTime: String(options.settledAt),
    oldestLedger: options.latestLedger - 17_280,
    oldestLedgerCloseTime: String(options.settledAt - 86_400),
  };

  const answer = (call: RpcCall): object | undefined => {
    switch (call.method) {
      case "getLatestLedger":
        return latest;
      case "simulateTransaction":
        return simulation(options, call.transaction);
      case "getLedgerEntries": {
        const key = xdr.LedgerKey.fromXDR(call.key, "base64");
        if (key.type !== "account" || key.account.accountId.type !== "publicKeyTypeEd25519") {
          return undefined;
        }
        const account = StrKey.encodeEd25519PublicKey(
          Buffer.from(key.account.accountId.ed25519.toBytes()),
        );
        return {
          latestLedger: options.latestLedger,
          entries: [
            {
              key: call.key,
              xdr: accountEntry(account).toXDR("base64"),
              lastModifiedLedgerSeq: options.latestLedger - 1,
            },
          ],
        };
      }
      case "sendTransaction": {
        const sentHash = Buffer.from(
          TransactionBuilder.fromXDR(call.transaction, NETWORK_PASSPHRASE).hash(),
        ).toString("hex");
        sent.set(sentHash, call.transaction);
        return { status: "PENDING", hash: sentHash, ...window };
      }
      case "getTransaction": {
        const envelope = sent.get(call.hash);
        return envelope === undefined
          ? { status: "NOT_FOUND", ...window }
          : {
              status: "SUCCESS",
              ...window,
              ledger: options.settledLedger,
              createdAt: options.settledAt,
              applicationOrder: 1,
              feeBump: false,
              envelopeXdr: envelope,
              resultXdr: SUCCESS_RESULT,
              resultMetaXdr: EMPTY_META,
            };
      }
      default: {
        const unknownCall: never = call;
        return unknownCall;
      }
    }
  };

  return {
    fetch: async (input, init) => {
      const request = new Request(input, init);
      if (new URL(request.url).origin !== new URL(options.url).origin) {
        return new Response("Not found", { status: 404 });
      }
      const { id, call } = requestOf(await request.json());
      const result = call === undefined ? undefined : answer(call);
      return Response.json(
        result === undefined
          ? {
              jsonrpc: "2.0",
              id,
              error: { code: -32_602, message: "The fake Stellar RPC can't answer this" },
            }
          : { jsonrpc: "2.0", id, result },
      );
    },
    sent: () => [...sent.keys()],
  };
}
