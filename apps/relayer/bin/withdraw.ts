import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { receivingAddress, walletId } from "@rayprotocol/core/wallets";
import { Keypair, StrKey, TransactionBuilder, rpc } from "@stellar/stellar-sdk";
import { Result, TaggedError } from "better-result";
import { isHex } from "viem";
import type { Hex } from "viem";
import { fastTransferFeeBps, maxFeeFor } from "../src/cctp/fees.ts";
import { waitForAttestation } from "../src/cctp/iris.ts";
import { evmRelayer } from "../src/evm/relayer.ts";
import {
  buildWithdrawal,
  feeBump,
  findTransaction,
  mintAndForward,
  signTransaction,
  submit,
  usdcBalance,
  xlmBalance,
} from "../src/stellar/transactions.ts";
import { EVM_TESTNETS, STELLAR_TESTNET } from "../src/testnet.ts";
import { checkBurnToStellar, matchLegMessages } from "../src/withdrawals/messages.ts";
import {
  legStatus,
  parseLegArgs,
  planLegs,
  withdrawalStatus,
} from "../src/withdrawals/withdrawal.ts";
import type { IrisDeps } from "../src/cctp/iris.ts";
import type { EvmChain } from "../src/evm/relayer.ts";
import type { EvmTestnet, EvmTestnetName } from "../src/testnet.ts";
import type { LegProgress, LegQuote } from "../src/withdrawals/withdrawal.ts";

type Quote = Readonly<{
  owner: string;
  index: number;
  walletId: string;
  receivingAddress: Hex;
  recipient: string;
  legs: ReadonlyArray<LegProgress>;
}>;
type Signed = Readonly<{
  unsignedXdr: string;
  signedXdr: string;
  feeBumpXdr: string;
  feeSource: string;
  hash: string;
  ownerXlmBefore: string;
}>;
type Landed = Signed & Readonly<{ ledger: number; ownerXlmAfter: string }>;

type Submitted = Quote & Readonly<{ stage: "submitted"; withdrawal: Landed }>;
type Progress =
  | (Quote & Readonly<{ stage: "quoted" }>)
  | (Quote & Readonly<{ stage: "signed"; withdrawal: Signed }>)
  | Submitted;
type Run = Pick<Quote, "receivingAddress" | "recipient">;

class LegStoppedError extends TaggedError("LegStoppedError")<{
  chain: EvmTestnetName;
  resumeFrom: LegProgress;
  message: string;
  cause: unknown;
}> {}

const STAGES: ReadonlyArray<Progress["stage"]> = ["quoted", "signed", "submitted"];
const ENV_FILE = new URL("../.env", import.meta.url);

if (existsSync(ENV_FILE)) {
  process.loadEnvFile(ENV_FILE);
}

const { values: args } = parseArgs({
  options: {
    index: { type: "string", default: "0" },
    leg: { type: "string", multiple: true, default: [] },
    recipient: { type: "string" },
    out: { type: "string", default: "results/withdrawal.json" },
  },
});

function fail(message: string): never {
  console.error(`\n✗ ${message}`);
  return process.exit(1);
}

function unwrap<T, E extends { readonly message: string }>(result: Result<T, E>): T {
  return result.isOk() ? result.value : fail(result.error.message);
}

function need(name: string): string {
  return process.env[name] || fail(`${name} is not set. Put it in apps/relayer/.env.`);
}

const keypair = (name: string) =>
  unwrap(
    Result.try({
      try: () => Keypair.fromSecret(need(name)),
      catch: () => new Error(`${name} isn't a Stellar secret key (S…)`),
    }),
  );

const owner = keypair("OWNER_SECRET");
const feeSource = keypair("RELAYER_STELLAR_SECRET");
const evmKey = need("RELAYER_EVM_PRIVATE_KEY");
const evmPrivateKey: Hex =
  isHex(evmKey) && evmKey.length === 66
    ? evmKey
    : fail("RELAYER_EVM_PRIVATE_KEY isn't a 0x-prefixed 32-byte hex key");
const relayers = Object.fromEntries(
  EVM_TESTNETS.map((testnet) => [
    testnet.name,
    evmRelayer(testnet, evmPrivateKey, process.env[testnet.rpcUrlVariable] || testnet.rpcUrl),
  ]),
);
const relayerOn = (chain: EvmTestnetName): EvmChain =>
  relayers[chain] ?? fail(`No relayer for ${chain}`);
const testnetOf = (chain: EvmTestnetName): EvmTestnet => relayerOn(chain).testnet;
const server = new rpc.Server(STELLAR_TESTNET.rpcUrl);
const iris: IrisDeps = {
  fetch: (url) => fetch(url),
  sleep: async (ms) => {
    await sleep(ms);
  },
  now: Date.now,
};

const index = Number(args.index);
if (!Number.isInteger(index) || index < 0 || index > 0xff_ff_ff_ff) {
  fail(`--index must be a Unified Wallet number from 0 to ${0xff_ff_ff_ff}, got ${args.index}`);
}
const requests = unwrap(parseLegArgs(args.leg));
const outFile = resolve(import.meta.dirname, "..", args.out);

const isProgress = (value: unknown): value is Progress =>
  typeof value === "object" &&
  value !== null &&
  "stage" in value &&
  STAGES.some((stage) => stage === value.stage) &&
  "legs" in value &&
  Array.isArray(value.legs) &&
  "owner" in value &&
  value.owner === owner.publicKey() &&
  "index" in value &&
  value.index === index;

const asProgress = (value: unknown): Progress | undefined =>
  isProgress(value) ? value : undefined;

const load = (): Progress | undefined => {
  if (!existsSync(outFile)) {
    return undefined;
  }
  const saved = unwrap(
    Result.try({
      try: () => asProgress(JSON.parse(readFileSync(outFile, "utf8"))),
      catch: () => new Error(`${outFile} isn't JSON`),
    }),
  );
  return (
    saved ??
    fail(
      `${outFile} isn't a saved Withdrawal of ${owner.publicKey()} #${index}; pass another --out`,
    )
  );
};

const save = (saved: Progress) => {
  mkdirSync(dirname(outFile), { recursive: true });
  const status = saved.stage === "submitted" ? withdrawalStatus(saved.legs) : "In progress";
  const legs = saved.legs.map((leg) => ({ ...leg, status: legStatus(leg) }));
  writeFileSync(outFile, `${JSON.stringify({ ...saved, status, legs }, null, 2)}\n`);
};

let stellarQueue: Promise<unknown> = Promise.resolve();
const oneStellarTransactionAtATime = <T>(task: () => Promise<T>): Promise<T> => {
  const run = stellarQueue.then(task, task);
  stellarQueue = run.catch(() => undefined);
  return run;
};

async function quote(): Promise<Progress> {
  const id = walletId(owner.publicKey(), index);
  const receiving = receivingAddress(id);
  const recipient = args.recipient ?? owner.publicKey();
  const balances = await Promise.all(
    EVM_TESTNETS.map(
      async (testnet) =>
        [testnet.name, unwrap(await relayerOn(testnet.name).usdcBalance(receiving))] as const,
    ),
  );
  const planned = unwrap(
    planLegs(
      {
        "base-sepolia": 0n,
        "arbitrum-sepolia": 0n,
        "arc-testnet": 0n,
        ...Object.fromEntries(balances),
      },
      requests,
    ),
  );
  if (StrKey.isValidEd25519PublicKey(recipient) || StrKey.isValidMed25519PublicKey(recipient)) {
    if (unwrap(await usdcBalance(server, recipient)) === undefined) {
      fail(`${recipient} has no USDC trustline, so mint_and_forward would fail. Add one first.`);
    }
  }
  const legs = await Promise.all(
    planned.map(async (leg): Promise<LegProgress> => {
      const testnet = testnetOf(leg.chain);
      if (!unwrap(await relayerOn(leg.chain).hasRayFactory())) {
        fail(`RayFactory has no code on ${testnet.label}, so its Leg can't be delivered.`);
      }
      const feeBps = unwrap(await fastTransferFeeBps(fetch, leg.domain, STELLAR_TESTNET.domain));
      return {
        stage: "sending",
        chain: leg.chain,
        domain: leg.domain,
        amount: leg.amount.toString(),
        maxFee: maxFeeFor(leg.amount, feeBps).toString(),
        feeBps,
        balance: leg.balance.toString(),
      };
    }),
  );
  return {
    stage: "quoted",
    owner: owner.publicKey(),
    index,
    walletId: id,
    receivingAddress: receiving,
    recipient,
    legs,
  };
}

async function step(progress: Exclude<Progress, Submitted>): Promise<Progress> {
  switch (progress.stage) {
    case "quoted": {
      console.log("1. Build the unsigned RayRouter.withdraw transaction");
      const unsigned = unwrap(
        await buildWithdrawal(server, {
          owner: progress.owner,
          index: progress.index,
          recipient: progress.recipient,
          legs: progress.legs.map((leg) => ({
            domain: leg.domain,
            amount: BigInt(leg.amount),
            maxFee: BigInt(leg.maxFee),
          })),
        }),
      );
      const unsignedXdr = unsigned.toXDR();
      console.log(`   ${unsignedXdr}`);
      console.log(`2. The Owner ${progress.owner} signs it`);
      const signedXdr = unwrap(signTransaction(unsignedXdr, owner));
      console.log(`3. Ray's fee account ${feeSource.publicKey()} fee-bumps it`);
      const bumped = unwrap(feeBump(signedXdr, feeSource));
      return {
        ...progress,
        stage: "signed",
        withdrawal: {
          unsignedXdr,
          signedXdr,
          feeBumpXdr: bumped.toXDR(),
          feeSource: feeSource.publicKey(),
          hash: Buffer.from(bumped.hash()).toString("hex"),
          ownerXlmBefore: unwrap(await xlmBalance(server, progress.owner)).toString(),
        },
      };
    }
    case "signed": {
      const { withdrawal } = progress;
      console.log(`   and submits ${withdrawal.hash}`);
      const landed =
        unwrap(await findTransaction(server, withdrawal.hash)) ??
        unwrap(
          await submit(
            server,
            TransactionBuilder.fromXdr(withdrawal.feeBumpXdr, STELLAR_TESTNET.networkPassphrase),
          ),
        );
      const ownerXlmAfter = unwrap(await xlmBalance(server, progress.owner)).toString();
      return {
        ...progress,
        stage: "submitted",
        withdrawal: { ...withdrawal, ledger: landed.ledger, ownerXlmAfter },
      };
    }
    default: {
      const unreachable: never = progress;
      return unreachable;
    }
  }
}

async function attest(progress: Submitted): Promise<Submitted> {
  console.log(`4. Poll Iris for the ${progress.legs.length} messages from Stellar`);
  const messages = unwrap(
    await waitForAttestation(iris, {
      sourceDomain: STELLAR_TESTNET.domain,
      txHash: progress.withdrawal.hash,
      count: progress.legs.length,
    }),
  );
  const matched = unwrap(matchLegMessages(progress.legs, messages));
  return {
    ...progress,
    legs: progress.legs.map((leg, at) => {
      const message = matched[at];
      return leg.stage === "sending" && message !== undefined
        ? { ...leg, stage: "attested", message }
        : leg;
    }),
  };
}

const stopped = (
  leg: LegProgress,
  message: string,
  resumeFrom: LegProgress = leg,
  cause: unknown = undefined,
) => new LegStoppedError({ chain: leg.chain, resumeFrom, message, cause });

const stopsLeg =
  (leg: LegProgress) =>
  (error: Readonly<{ message: string }>): LegStoppedError =>
    LegStoppedError.is(error) ? error : stopped(leg, error.message, leg, error);

async function advance(run: Run, leg: LegProgress): Promise<Result<LegProgress, LegStoppedError>> {
  const evm = relayerOn(leg.chain);
  const { label } = evm.testnet;
  const say = (line: string) => console.log(`   [${label}] ${line}`);
  switch (leg.stage) {
    case "sending":
      return Result.err(stopped(leg, `${label}: Iris hasn't attested this Leg's message yet`));
    case "attested": {
      say(`receiveMessage for nonce ${leg.message.header.nonce} from ${evm.relayer}`);
      const delivered = await evm.isDelivered(leg.message);
      if (delivered.isOk() && delivered.value) {
        return Result.err(
          stopped(
            leg,
            `${label}: message ${leg.message.header.nonce} was already delivered. Find that receiveMessage transaction and save it in ${outFile}.`,
          ),
        );
      }
      return (await delivered.andThenAsync(() => evm.deliver(leg.message)))
        .map((hash): LegProgress => ({
          ...leg,
          stage: "delivered",
          delivery: { hash, relayer: evm.relayer },
        }))
        .mapError(stopsLeg(leg));
    }
    case "delivered": {
      const outcome = await evm.legOutcome(leg.delivery.hash, run.receivingAddress);
      if (outcome.isErr() && outcome.error._tag === "DeliveryRevertedError") {
        return Result.err(
          stopped(leg, outcome.error.message, { ...leg, stage: "attested" }, outcome.error),
        );
      }
      if (outcome.isErr()) {
        return Result.err(stopsLeg(leg)(outcome.error));
      }
      say(`${leg.delivery.hash}: Leg ${outcome.value.status}`);
      if (outcome.value.status === "burned") {
        return Result.ok({ ...leg, stage: "burned" });
      }
      const { amount, balance } = outcome.value;
      const nonceUsed = await evm.isDelivered(leg.message);
      if (nonceUsed.isOk() && !nonceUsed.value) {
        return Result.err(
          stopped(
            leg,
            `${label}: the Leg failed, but message ${leg.message.header.nonce} isn't marked as used`,
          ),
        );
      }
      return (await nonceUsed.andThenAsync(() => evm.redelivery(leg.message)))
        .mapError(stopsLeg(leg))
        .andThen((redelivery) =>
          redelivery.status === "refused"
            ? Result.ok<LegProgress>({
                ...leg,
                stage: "failed",
                failure: {
                  amount: amount.toString(),
                  balance: balance.toString(),
                  redeliveryRefused: redelivery.reason,
                },
              })
            : Result.err(
                stopped(
                  leg,
                  `${label}: the Leg failed, but MessageTransmitterV2 would still take message ${leg.message.header.nonce} again`,
                ),
              ),
        );
    }
    case "burned": {
      say("poll Iris for the burn");
      return (
        await waitForAttestation(iris, { sourceDomain: leg.domain, txHash: leg.delivery.hash })
      )
        .andThen(([burn]) =>
          burn === undefined
            ? Result.err(stopped(leg, `${label}: Iris attested no burn for ${leg.delivery.hash}`))
            : checkBurnToStellar(burn),
        )
        .map((burn): LegProgress => ({ ...leg, stage: "burnAttested", burn }))
        .mapError(stopsLeg(leg));
    }
    case "burnAttested": {
      const minted = await oneStellarTransactionAtATime(() =>
        Result.gen(async function* () {
          say("call mint_and_forward");
          const before = yield* Result.await(usdcBalance(server, run.recipient));
          const mint = yield* Result.await(mintAndForward(server, feeSource, leg.burn));
          const after = yield* Result.await(usdcBalance(server, run.recipient));
          return Result.ok({ mint, before: before ?? 0n, after: after ?? 0n });
        }),
      );
      return minted
        .map(({ mint, before, after }): LegProgress => ({
          ...leg,
          stage: "minted",
          mint: {
            hash: mint.hash,
            ledger: mint.ledger,
            recipientUsdcBefore: before.toString(),
            recipientUsdcAfter: after.toString(),
          },
        }))
        .mapError(stopsLeg(leg));
    }
    case "minted":
    case "failed":
      return Result.ok(leg);
    default: {
      const unreachable: never = leg;
      return unreachable;
    }
  }
}

const isSettled = (leg: LegProgress) => legStatus(leg) !== "Sending";

async function relayLeg(
  run: Run,
  leg: LegProgress,
  update: (leg: LegProgress) => void,
): Promise<string | undefined> {
  if (isSettled(leg)) {
    return undefined;
  }
  const next = await advance(run, leg);
  if (next.isErr()) {
    update(next.error.resumeFrom);
    return next.error.message;
  }
  update(next.value);
  return relayLeg(run, next.value, update);
}

const describeLeg = (leg: LegQuote) => {
  const testnet = testnetOf(leg.chain);
  const short =
    BigInt(leg.amount) > BigInt(leg.balance)
      ? `, holds only ${leg.balance}, so this Leg will fail and its money stays`
      : "";
  return `${testnet.label.padEnd(17)} ${leg.amount} USDC subunits, max fee ${leg.maxFee} (${leg.feeBps} bps)${short}`;
};

const sameLegs = (legs: ReadonlyArray<LegQuote>) =>
  requests.length === 0 ||
  (requests.length === legs.length &&
    requests.every(
      (request, at) =>
        legs[at]?.chain === request.chain.name &&
        (request.amount === undefined || request.amount.toString() === legs[at]?.amount),
    ));

const resumed = load();
if (
  resumed !== undefined &&
  (!sameLegs(resumed.legs) ||
    (args.recipient !== undefined && args.recipient !== resumed.recipient))
) {
  fail(
    `${outFile} already holds a Withdrawal with other values; pass another --out to start a new one, or run again with no --leg and --recipient to resume it`,
  );
}
let progress = resumed ?? (await quote());
save(progress);
console.log(`Owner             ${progress.owner}`);
console.log(`Unified Wallet    ${progress.walletId} (#${progress.index})`);
console.log(`Receiving address ${progress.receivingAddress}`);
console.log(`Recipient         ${progress.recipient}`);
for (const leg of progress.legs) {
  console.log(`Leg               ${describeLeg(leg)}`);
}
console.log("");
while (progress.stage !== "submitted") {
  progress = await step(progress);
  save(progress);
}
let landed: Submitted = progress;
if (landed.legs.some((leg) => leg.stage === "sending")) {
  landed = await attest(landed);
  save(landed);
}
const stuck = (
  await Promise.all(
    landed.legs.map((leg, at) =>
      relayLeg(landed, leg, (next) => {
        landed = { ...landed, legs: landed.legs.with(at, next) };
        save(landed);
      }),
    ),
  )
).flatMap((message) => (message === undefined ? [] : [message]));

const { withdrawal } = landed;
console.log(`\nStellar withdraw  ${withdrawal.hash} (ledger ${withdrawal.ledger})`);
for (const leg of landed.legs) {
  const testnet = testnetOf(leg.chain);
  console.log(`\n${testnet.label}: ${legStatus(leg)}`);
  if ("delivery" in leg) {
    console.log(`  receiveMessage  ${testnet.explorerTx}${leg.delivery.hash}`);
  }
  if (leg.stage === "minted") {
    console.log(`  mint_and_forward ${leg.mint.hash} (ledger ${leg.mint.ledger})`);
    console.log(
      `  recipient USDC  ${leg.mint.recipientUsdcBefore} → ${leg.mint.recipientUsdcAfter} (7 decimals)`,
    );
  }
  if (leg.stage === "failed") {
    console.log(
      `  asked for ${leg.failure.amount}, held ${leg.failure.balance}; nothing moved. Delivering the message again reverts: ${leg.failure.redeliveryRefused}`,
    );
  }
}
console.log(
  `\nOwner XLM         ${withdrawal.ownerXlmBefore} → ${withdrawal.ownerXlmAfter} stroops`,
);
console.log(`Withdrawal        ${withdrawalStatus(landed.legs)}`);
console.log(`Saved             ${outFile}`);
if (stuck.length > 0) {
  fail(`${stuck.join("\n  ")}\nRun again to carry on from ${outFile}.`);
}
if (withdrawal.ownerXlmBefore !== withdrawal.ownerXlmAfter) {
  fail("The Owner's XLM balance changed, so the Owner paid a fee.");
}
if (withdrawalStatus(landed.legs) !== "Done") {
  fail(`The Withdrawal is ${withdrawalStatus(landed.legs)}.`);
}
