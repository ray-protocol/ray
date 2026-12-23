import { Result } from "better-result";
import { STELLAR_TESTNET, evmTestnet } from "@rayprotocol/core/chains";
import type { EvmChainName } from "@rayprotocol/core/chains";
import { createIris } from "@rayprotocol/circle/iris";
import { createActivityService } from "@rayprotocol/core/activity";
import type {
  StellarUsdcReader,
  UsdcReader,
  UsdcTransfer,
  WalletActivity,
} from "@rayprotocol/core/activity";
import { createOwnerService } from "@rayprotocol/core/owners";
import type { IssuedApiKey } from "@rayprotocol/core/owners";
import { EvmRpcError } from "@rayprotocol/core/withdrawals";
import { receivingAddress, walletId } from "@rayprotocol/core/wallets";
import type {
  ContractEvent,
  EvmChainClient,
  LegOutcome,
  StellarClient,
} from "@rayprotocol/core/withdrawals";
import {
  feeBump,
  inspectWithdrawal,
  signTransaction,
  withdrawOperation,
} from "@rayprotocol/stellar/transactions";
import { Account, Keypair, TransactionBuilder } from "@stellar/stellar-sdk";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import { composeRelayer } from "../src/server/relayer.ts";
import type { RelayerPorts } from "../src/server/relayer.ts";
import {
  quoteWithdrawal,
  submitWithdrawal,
  withdrawalHistory,
  withdrawalStatus,
} from "../src/server/withdrawing.ts";
import type { OwnerData } from "../src/lib/use-owner-data.ts";
import { ServerError, fromWire, toWire } from "../src/lib/wire.ts";
import type { Wire } from "../src/lib/wire.ts";
import type { OwnerActivity, OwnerBalances } from "../src/server/activity.ts";
import fixtures from "./fixtures/iris.json" with { type: "json" };

const FEE_ACCOUNT = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 8));
const NETWORK = "Test SDF Network ; September 2015";
export const START = Date.UTC(2026, 11, 20, 12, 0, 0);
const DELIVERY = `0x${"de".repeat(32)}` as const;
export const BUYER = "0x721b6Cc64636C97ca54abD0E887669Db1F9781D3" as const;

export type ScriptedPayment = UsdcTransfer & {
  readonly chain: EvmChainName;
  readonly to: Parameters<UsdcReader["balanceOf"]>[0];
};

const rejectsClicks = () =>
  Promise.resolve(Result.err(new ServerError({ message: "A page test does not click." })));

export type Script = {
  balances: Record<EvmChainName, bigint>;
  payments: Array<ScriptedPayment>;
  stellarBalance: bigint;
  failedDeliveries: Record<EvmChainName, number>;
  outcomes: Partial<Record<EvmChainName, LegOutcome>>;
};

export type Session = string | undefined;

const hex = (bytes: Uint8Array): string => Buffer.from(bytes).toString("hex");

const answers = (recording: keyof typeof fixtures) => fixtures[recording].answers;

const iris = (url: string): Promise<Response> => {
  if (url.includes("/v2/burn/USDC/fees/")) {
    return Promise.resolve(Response.json([{ finalityThreshold: 1000, minimumFee: 1.3 }]));
  }
  const recording = url.includes("/v2/messages/27") ? "threeLegs" : "baseBurn";
  return Promise.resolve(Response.json(answers(recording).at(-1)?.body));
};

export const valueOf = <T>(wire: Wire<T>): T => fromWire(wire).unwrap();

export function testWorld() {
  const ownerKey = Keypair.random();
  const owner = ownerKey.publicKey();
  const otherKey = Keypair.random();
  let clock = START;
  const script: Script = {
    balances: { "base-sepolia": 49_000_000n, "arbitrum-sepolia": 0n, "arc-testnet": 0n },
    payments: [],
    stellarBalance: 30_000_000n,
    failedDeliveries: { "base-sepolia": 0, "arbitrum-sepolia": 0, "arc-testnet": 0 },
    outcomes: {},
  };
  const delivered = new Set<string>();
  const scheduled: Array<string> = [];
  const submitted: Array<string> = [];
  let sequence = 40;

  const chain = (name: EvmChainName): EvmChainClient => ({
    chain: evmTestnet(name),
    relayer: "0x0000000000000000000000000000000000000009",
    hasRayFactory: () => Promise.resolve(Result.ok(true)),
    usdcBalance: () => Promise.resolve(Result.ok(script.balances[name])),
    isDelivered: ({ header }) => Promise.resolve(Result.ok(delivered.has(header.nonce))),
    deliver: ({ header }) => {
      if (script.failedDeliveries[name] > 0) {
        script.failedDeliveries[name] -= 1;
        return Promise.resolve(
          Result.err(
            new EvmRpcError({
              chain: name,
              operation: "receiveMessage",
              message: "the RPC dropped the transaction",
              cause: undefined,
            }),
          ),
        );
      }
      delivered.add(header.nonce);
      return Promise.resolve(Result.ok(DELIVERY));
    },
    redelivery: () =>
      Promise.resolve(Result.ok({ status: "refused", reason: "Nonce already used" })),
    legOutcome: () =>
      Promise.resolve(
        Result.ok(
          script.outcomes[name] ?? { status: "burned", amount: script.balances[name], maxFee: 0n },
        ),
      ),
  });

  const stellarReceiving: ReadonlySet<string> = new Set(
    [owner, otherKey.publicKey()].flatMap((anOwner) =>
      [0, 1, 2].map((index) => receivingAddress(walletId(anOwner, index), "stellar")),
    ),
  );

  const stellarBalanceOf = (address: string): bigint =>
    stellarReceiving.has(address) ? script.stellarBalance : 0n;

  const eventsOf = (innerXdr: string): ReadonlyArray<ContractEvent> => {
    const call = inspectWithdrawal(innerXdr).unwrap();
    if (call.stellarAmount === 0n) {
      return [];
    }
    const topics = [call.owner, call.index];
    return call.stellarAmount > script.stellarBalance
      ? [
          {
            contract: STELLAR_TESTNET.rayController,
            topics: ["stellar_leg_failed", ...topics],
            data: {
              amount: call.stellarAmount,
              balance: script.stellarBalance,
              reason: ["AboveBalance"],
              recipient: call.recipient,
            },
          },
        ]
      : [
          {
            contract: STELLAR_TESTNET.rayController,
            topics: ["stellar_leg_sent", ...topics],
            data: { amount: call.stellarAmount, recipient: call.recipient },
          },
        ];
  };

  const stellar: StellarClient = {
    feeSource: FEE_ACCOUNT.publicKey(),
    buildWithdrawal: (call, expiresAt) => {
      sequence += 1;
      const transaction = new TransactionBuilder(new Account(call.owner, String(sequence)), {
        fee: "100",
        networkPassphrase: NETWORK,
      })
        .addOperation(withdrawOperation(call).unwrap())
        .setTimebounds(0, expiresAt)
        .build();
      return Promise.resolve(Result.ok(transaction.toXDR()));
    },
    inspectWithdrawal,
    simulateWithdrawal: () => Promise.resolve(Result.ok(undefined)),
    feeBump: (signedXdr) =>
      feeBump(signedXdr, FEE_ACCOUNT).map((bumped) => ({
        xdr: bumped.toXDR(),
        hash: hex(bumped.hash()),
      })),
    findTransaction: () => Promise.resolve(Result.ok(undefined)),
    submit: (bumpedXdr) => {
      submitted.push(bumpedXdr);
      const bumped = TransactionBuilder.fromXDR(bumpedXdr, NETWORK);
      const events = "innerTransaction" in bumped ? eventsOf(bumped.innerTransaction.toXDR()) : [];
      return Promise.resolve(Result.ok({ hash: hex(bumped.hash()), ledger: 7, events }));
    },
    mintAndForward: () => Promise.resolve(Result.ok({ hash: "mint-hash", ledger: 8 })),
    findMint: () => Promise.resolve(Result.ok(undefined)),
    xlmBalance: () => Promise.resolve(Result.ok(100n)),
    usdcBalance: (address) => Promise.resolve(Result.ok(stellarBalanceOf(address))),
  };

  const usdcReader = (name: EvmChainName): UsdcReader => ({
    chain: evmTestnet(name),
    maxBlockRange: 1000,
    maxRangesPerRead: 10,
    head: () => Promise.resolve(Result.ok(evmTestnet(name).paymentsFromBlock + 10)),
    balanceOf: () => Promise.resolve(Result.ok(script.balances[name])),
    transfersTo: (holder, range) =>
      Promise.resolve(
        Result.ok(
          script.payments
            .filter(
              (payment) =>
                payment.chain === name &&
                payment.to === holder &&
                payment.blockNumber >= range.fromBlock &&
                payment.blockNumber <= range.toBlock,
            )
            .map(({ chain: _chain, to: _to, ...transfer }) => transfer),
        ),
      ),
  });

  const stellarUsdcReader: StellarUsdcReader = {
    chain: STELLAR_TESTNET,
    balance: (holder) => Promise.resolve(Result.ok(stellarBalanceOf(holder))),
  };

  const db = drizzle(env.DB);

  const owners = createOwnerService({
    db,
    now: () => clock,
    randomBytes: (length) => crypto.getRandomValues(new Uint8Array(length)),
    newId: () => crypto.randomUUID(),
  });

  const activity = createActivityService({
    db,
    readers: {
      "base-sepolia": usdcReader("base-sepolia"),
      "arbitrum-sepolia": usdcReader("arbitrum-sepolia"),
      "arc-testnet": usdcReader("arc-testnet"),
    },
    stellar: stellarUsdcReader,
  });

  const unifiedWallets = async () => (await owners.unifiedWallets(owner)).unwrap();

  const receive = (to: ScriptedPayment["to"], chain: EvmChainName, amount: bigint): void => {
    const blockNumber = evmTestnet(chain).paymentsFromBlock + script.payments.length + 1;
    script.payments.push({
      chain,
      to,
      amount,
      blockNumber,
      transactionHash: `0x${blockNumber.toString(16).padStart(64, "0")}`,
      logIndex: 1,
      sender: BUYER,
      paidAt: clock,
    });
  };

  const pages = {
    receive,
    ownerData: async (issuedKey?: IssuedApiKey): Promise<OwnerData> => ({
      wallets: await unifiedWallets(),
      apiKeys: (await owners.apiKeys(owner)).unwrap(),
      issuedKey,
      creatingWallet: false,
      creatingKey: false,
      revoking: undefined,
      addWallet: rejectsClicks,
      renameWallet: rejectsClicks,
      addKey: () => undefined,
      revoke: () => undefined,
      forgetIssuedKey: () => undefined,
    }),
    balances: async (): Promise<Wire<OwnerBalances>> => {
      const { items } = await unifiedWallets();
      return toWire(
        Result.ok({
          wallets: await Promise.all(
            items.map(async (wallet) => ({
              index: wallet.index,
              chains: await activity.balances(wallet),
            })),
          ),
        }),
      );
    },
    ownerActivity: async (): Promise<Wire<OwnerActivity>> => {
      const { items } = await unifiedWallets();
      return toWire(
        Result.all(
          await Promise.all(
            items.map(async (wallet) =>
              (await activity.activity(wallet)).map((read) => ({
                index: wallet.index,
                activity: read,
              })),
            ),
          ),
        ).map((wallets): OwnerActivity => ({ wallets })),
      );
    },
    walletActivity: async (index: number): Promise<Wire<WalletActivity>> => {
      const { items } = await unifiedWallets();
      const wallet = items.find((item) => item.index === index);
      return wallet === undefined
        ? { ok: false, message: `You have no Unified Wallet with the number ${index}.` }
        : toWire(await activity.activity(wallet));
    },
  };

  const ports = (): RelayerPorts => ({
    chains: {
      "base-sepolia": chain("base-sepolia"),
      "arbitrum-sepolia": chain("arbitrum-sepolia"),
      "arc-testnet": chain("arc-testnet"),
    },
    stellar,
    attestations: createIris({
      fetch: iris,
      sleep: () => Promise.resolve(),
      now: () => clock,
    }),
  });

  const relayerFor = composeRelayer(ports, () => clock);
  const deps = {
    relayer: relayerFor(env),
    schedule: (id: string): Promise<void> => {
      scheduled.push(id);
      return Promise.resolve();
    },
  };

  const callsAs = (session: Session) => ({
    quote: (input: unknown) => quoteWithdrawal(deps, session, input),
    submit: (input: unknown) => submitWithdrawal(deps, session, input),
    status: (id: string) => withdrawalStatus(deps, session, { id }),
    history: (index: number) => withdrawalHistory(deps, session, { index }),
  });

  const asOwner = callsAs(owner);

  const quoted = async (index = 0, legs?: ReadonlyArray<unknown>): Promise<string> => {
    const answer = valueOf(await asOwner.quote({ index, legs }));
    return signTransaction(answer.transaction, ownerKey).unwrap();
  };

  const quotedByOther = async (index = 0, legs?: ReadonlyArray<unknown>): Promise<string> => {
    const answer = valueOf(await callsAs(otherKey.publicKey()).quote({ index, legs }));
    return signTransaction(answer.transaction, otherKey).unwrap();
  };

  return {
    owner,
    otherOwner: otherKey.publicKey(),
    ...asOwner,
    as: callsAs,
    quoted,
    quotedByOther,
    script,
    owners,
    pages,
    scheduled: () => scheduled,
    submitted: () => submitted,
    advanceClock: (ms: number) => {
      clock += ms;
    },
    now: () => clock,
    runDelivery: (id: string) => relayerFor(env).advance(id),
    sign: (transaction: string): string => signTransaction(transaction, ownerKey).unwrap(),
  };
}
