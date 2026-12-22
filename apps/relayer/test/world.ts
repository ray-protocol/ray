import { Result } from "better-result";
import { STELLAR_TESTNET, evmTestnet } from "@rayprotocol/core/chains";
import type { EvmChainName } from "@rayprotocol/core/chains";
import { createIris } from "@rayprotocol/circle/iris";
import { EvmRpcError } from "@rayprotocol/core/withdrawals";
import { stellarReceivingAddress, walletId } from "@rayprotocol/core/wallets";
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
import { composeRelayer } from "../src/ray.ts";
import type { Ports } from "../src/ray.ts";
import { createApp } from "../src/routes.ts";
import fixtures from "./fixtures/iris.json" with { type: "json" };

const FEE_ACCOUNT = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 8));
const NETWORK = "Test SDF Network ; September 2015";
export const START = Date.UTC(2026, 11, 20, 12, 0, 0);
const DELIVERY = `0x${"de".repeat(32)}` as const;

export type Script = {
  balances: Record<EvmChainName, bigint>;
  stellarBalance: bigint;
  failedDeliveries: Record<EvmChainName, number>;
  outcomes: Partial<Record<EvmChainName, LegOutcome>>;
};

const hex = (bytes: Uint8Array): string => Buffer.from(bytes).toString("hex");

const answers = (recording: keyof typeof fixtures) => fixtures[recording].answers;

const iris = (url: string): Promise<Response> => {
  if (url.includes("/v2/burn/USDC/fees/")) {
    return Promise.resolve(Response.json([{ finalityThreshold: 1000, minimumFee: 1.3 }]));
  }
  const recording = url.includes("/v2/messages/27") ? "threeLegs" : "baseBurn";
  return Promise.resolve(Response.json(answers(recording).at(-1)?.body));
};

export function testWorld() {
  const ownerKey = Keypair.random();
  const owner = ownerKey.publicKey();
  let clock = START;
  const script: Script = {
    balances: { "base-sepolia": 49_000_000n, "arbitrum-sepolia": 0n, "arc-testnet": 0n },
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
    [0, 1, 2].map((index) => stellarReceivingAddress(walletId(owner, index))),
  );

  const eventsOf = (innerXdr: string): ReadonlyArray<ContractEvent> => {
    const call = inspectWithdrawal(innerXdr).unwrap();
    if (call.contract !== "RayController") {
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
    xlmBalance: () => Promise.resolve(Result.ok(100n)),
    usdcBalance: (address) =>
      Promise.resolve(Result.ok(stellarReceiving.has(address) ? script.stellarBalance : 0n)),
  };

  const ports = (): Ports => ({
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
  const app = createApp(relayerFor, () => (id) => {
    scheduled.push(id);
    return Promise.resolve();
  });

  const request = (path: string) => app.request(`https://relayer.test${path}`, undefined, env);

  const post = (path: string, body: unknown) =>
    app.request(
      `https://relayer.test${path}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
      env,
    );

  const preflight = (path: string) =>
    app.request(
      `https://relayer.test${path}`,
      {
        method: "OPTIONS",
        headers: { Origin: "https://ray.test", "Access-Control-Request-Method": "POST" },
      },
      env,
    );

  const quoted = async (index = 0, legs?: ReadonlyArray<unknown>): Promise<string> => {
    const body = await (
      await post("/quotes", { owner, index, legs })
    ).json<{ transaction: string }>();
    return signTransaction(body.transaction, ownerKey).unwrap();
  };

  return {
    owner,
    quoted,
    script,
    scheduled: () => scheduled,
    submitted: () => submitted,
    advanceClock: (ms: number) => {
      clock += ms;
    },
    now: () => clock,
    request,
    post,
    preflight,
    runDelivery: (id: string) => relayerFor(env).advance(id),
    sign: (transaction: string): string => signTransaction(transaction, ownerKey).unwrap(),
  };
}
