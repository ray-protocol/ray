import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { receivingAddress, walletId } from "@rayprotocol/x402";
import { Keypair, StrKey, TransactionBuilder, rpc } from "@stellar/stellar-sdk";
import { Result } from "better-result";
import { isHex } from "viem";
import type { Hex } from "viem";
import {
  BASE_SEPOLIA,
  STELLAR_TESTNET,
  baseSepoliaRelayer,
  buildWithdrawal,
  checkBurnToStellar,
  checkLegMessage,
  fastTransferFeeBps,
  feeBump,
  findTransaction,
  maxFeeFor,
  mintAndForward,
  signTransaction,
  submit,
  usdcBalance,
  waitForAttestation,
  xlmBalance,
} from "../src/index.ts";
import type { AttestedMessage, IrisDeps } from "../src/index.ts";

type Quote = Readonly<{
  owner: string;
  index: number;
  walletId: string;
  receivingAddress: Hex;
  recipient: string;
  leg: Readonly<{ domain: number; amount: string; maxFee: string; feeBps: number }>;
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
type Delivery = Readonly<{ hash: Hex; relayer: Hex }>;
type Mint = Readonly<{
  hash: string;
  ledger: number;
  recipientUsdcBefore: string;
  recipientUsdcAfter: string;
}>;

type Progress =
  | (Quote & Readonly<{ stage: "quoted" }>)
  | (Quote & Readonly<{ stage: "signed"; withdrawal: Signed }>)
  | (Quote & Readonly<{ stage: "submitted"; withdrawal: Landed }>)
  | (Quote & Readonly<{ stage: "attested"; withdrawal: Landed; message: AttestedMessage }>)
  | (Quote &
      Readonly<{
        stage: "delivered";
        withdrawal: Landed;
        message: AttestedMessage;
        delivery: Delivery;
      }>)
  | (Quote &
      Readonly<{
        stage: "legFailed";
        withdrawal: Landed;
        message: AttestedMessage;
        delivery: Delivery;
        failure: Readonly<{ amount: string; balance: string }>;
      }>)
  | (Quote &
      Readonly<{
        stage: "burned";
        withdrawal: Landed;
        message: AttestedMessage;
        delivery: Delivery;
      }>)
  | (Quote &
      Readonly<{
        stage: "burnAttested";
        withdrawal: Landed;
        message: AttestedMessage;
        delivery: Delivery;
        burn: AttestedMessage;
      }>)
  | (Quote &
      Readonly<{
        stage: "minted";
        withdrawal: Landed;
        message: AttestedMessage;
        delivery: Delivery;
        burn: AttestedMessage;
        mint: Mint;
      }>);

const STAGES: ReadonlyArray<Progress["stage"]> = [
  "quoted",
  "signed",
  "submitted",
  "attested",
  "delivered",
  "legFailed",
  "burned",
  "burnAttested",
  "minted",
];
const ONE_USDC = 1_000_000n;
const ENV_FILE = new URL("../.env", import.meta.url);

if (existsSync(ENV_FILE)) {
  process.loadEnvFile(ENV_FILE);
}

const { values: args } = parseArgs({
  options: {
    index: { type: "string", default: "0" },
    amount: { type: "string" },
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
  return process.env[name] || fail(`${name} is not set. Put it in packages/relayer/.env.`);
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
const evm = baseSepoliaRelayer(
  isHex(evmKey) && evmKey.length === 66
    ? evmKey
    : fail("RELAYER_EVM_PRIVATE_KEY isn't a 0x-prefixed 32-byte hex key"),
  process.env.BASE_SEPOLIA_RPC_URL || BASE_SEPOLIA.rpcUrl,
);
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
const outFile = resolve(import.meta.dirname, "..", args.out);

const isProgress = (value: unknown): value is Progress =>
  typeof value === "object" &&
  value !== null &&
  "stage" in value &&
  STAGES.some((stage) => stage === value.stage) &&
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

const save = (progress: Progress) => {
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, `${JSON.stringify(progress, null, 2)}\n`);
};

async function quote(): Promise<Progress> {
  const id = walletId(owner.publicKey(), index);
  const receiving = receivingAddress(id);
  const recipient = args.recipient ?? owner.publicKey();
  const balance = unwrap(await evm.usdcBalance(receiving));
  const amount = args.amount === undefined ? balance : BigInt(args.amount);
  if (amount < ONE_USDC || amount > balance) {
    fail(
      `Receiving address ${receiving} holds ${balance} USDC subunits on Base Sepolia. A Leg needs at least ${ONE_USDC} and at most the balance. Fund it from https://faucet.circle.com first.`,
    );
  }
  if (StrKey.isValidEd25519PublicKey(recipient) || StrKey.isValidMed25519PublicKey(recipient)) {
    if (unwrap(await usdcBalance(server, recipient)) === undefined) {
      fail(`${recipient} has no USDC trustline, so mint_and_forward would fail. Add one first.`);
    }
  }
  const feeBps = unwrap(
    await fastTransferFeeBps(fetch, BASE_SEPOLIA.domain, STELLAR_TESTNET.domain),
  );
  return {
    stage: "quoted",
    owner: owner.publicKey(),
    index,
    walletId: id,
    receivingAddress: receiving,
    recipient,
    leg: {
      domain: BASE_SEPOLIA.domain,
      amount: amount.toString(),
      maxFee: maxFeeFor(amount, feeBps).toString(),
      feeBps,
    },
  };
}

async function step(progress: Progress): Promise<Progress> {
  switch (progress.stage) {
    case "quoted": {
      console.log("1. Build the unsigned RayRouter.withdraw transaction");
      const unsigned = unwrap(
        await buildWithdrawal(server, {
          owner: progress.owner,
          index: progress.index,
          recipient: progress.recipient,
          legs: [
            {
              domain: progress.leg.domain,
              amount: BigInt(progress.leg.amount),
              maxFee: BigInt(progress.leg.maxFee),
            },
          ],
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
    case "submitted": {
      console.log("4. Poll Iris for the message from Stellar");
      const messages = unwrap(
        await waitForAttestation(iris, {
          sourceDomain: STELLAR_TESTNET.domain,
          txHash: progress.withdrawal.hash,
        }),
      );
      const [message] = messages;
      if (message === undefined || messages.length !== 1) {
        fail(`Iris attested ${messages.length} messages for one Leg`);
      }
      return {
        ...progress,
        stage: "attested",
        message: unwrap(checkLegMessage(message, progress.leg.domain)),
      };
    }
    case "attested": {
      console.log(
        `   receiveMessage for nonce ${progress.message.header.nonce} from ${evm.relayer}`,
      );
      if (unwrap(await evm.isDelivered(progress.message))) {
        fail(
          `Message ${progress.message.header.nonce} was already delivered. Find that receiveMessage transaction and save it in ${outFile}.`,
        );
      }
      const hash = unwrap(await evm.deliver(progress.message));
      return { ...progress, stage: "delivered", delivery: { hash, relayer: evm.relayer } };
    }
    case "delivered": {
      const outcome = await evm.legOutcome(progress.delivery.hash, progress.receivingAddress);
      if (outcome.isErr() && outcome.error._tag === "DeliveryRevertedError") {
        save({ ...progress, stage: "attested" });
      }
      const leg = unwrap(outcome);
      console.log(`   Base Sepolia ${progress.delivery.hash}: Leg ${leg.status}`);
      return leg.status === "burned"
        ? { ...progress, stage: "burned" }
        : {
            ...progress,
            stage: "legFailed",
            failure: { amount: leg.amount.toString(), balance: leg.balance.toString() },
          };
    }
    case "burned": {
      console.log("5. Poll Iris for the burn");
      const [burn] = unwrap(
        await waitForAttestation(iris, {
          sourceDomain: BASE_SEPOLIA.domain,
          txHash: progress.delivery.hash,
        }),
      );
      return {
        ...progress,
        stage: "burnAttested",
        burn: unwrap(
          checkBurnToStellar(burn ?? fail(`Iris attested no burn for ${progress.delivery.hash}`)),
        ),
      };
    }
    case "burnAttested": {
      console.log("   and call mint_and_forward");
      const before = unwrap(await usdcBalance(server, progress.recipient)) ?? 0n;
      const minted = unwrap(await mintAndForward(server, feeSource, progress.burn));
      const after = unwrap(await usdcBalance(server, progress.recipient)) ?? 0n;
      return {
        ...progress,
        stage: "minted",
        mint: {
          hash: minted.hash,
          ledger: minted.ledger,
          recipientUsdcBefore: before.toString(),
          recipientUsdcAfter: after.toString(),
        },
      };
    }
    case "legFailed":
    case "minted":
      return progress;
    default: {
      const unreachable: never = progress;
      return unreachable;
    }
  }
}

const resumed = load();
if (
  resumed !== undefined &&
  ((args.amount !== undefined && args.amount !== resumed.leg.amount) ||
    (args.recipient !== undefined && args.recipient !== resumed.recipient))
) {
  fail(
    `${outFile} already holds a Withdrawal with other values; pass another --out to start a new one`,
  );
}
let progress = resumed ?? (await quote());
save(progress);
console.log(`Owner             ${progress.owner}`);
console.log(`Unified Wallet    ${progress.walletId} (#${progress.index})`);
console.log(`Receiving address ${progress.receivingAddress}`);
console.log(`Recipient         ${progress.recipient}`);
console.log(
  `Leg               ${progress.leg.amount} USDC subunits from Base Sepolia, max fee ${progress.leg.maxFee} (${progress.leg.feeBps} bps)\n`,
);
while (progress.stage !== "minted" && progress.stage !== "legFailed") {
  progress = await step(progress);
  save(progress);
}

const { withdrawal } = progress;
console.log(`\nStellar withdraw  ${withdrawal.hash} (ledger ${withdrawal.ledger})`);
console.log(`Base receive      ${progress.delivery.hash}`);
if (progress.stage === "legFailed") {
  fail(
    `The Leg failed: it asked for ${progress.failure.amount} and the Receiving address held ${progress.failure.balance}. Nothing moved.`,
  );
}
console.log(`Stellar mint      ${progress.mint.hash} (ledger ${progress.mint.ledger})`);
console.log(
  `Recipient USDC    ${progress.mint.recipientUsdcBefore} → ${progress.mint.recipientUsdcAfter} (7 decimals)`,
);
console.log(`Owner XLM         ${withdrawal.ownerXlmBefore} → ${withdrawal.ownerXlmAfter} stroops`);
console.log(`Saved             ${outFile}`);
if (withdrawal.ownerXlmBefore !== withdrawal.ownerXlmAfter) {
  fail("The Owner's XLM balance changed, so the Owner paid a fee.");
}
