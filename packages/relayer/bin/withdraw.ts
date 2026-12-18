import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { Keypair, StrKey, rpc } from "@stellar/stellar-sdk";
import type { Result } from "better-result";
import { RAY_FACTORY, receivingAddress, walletId } from "@rayprotocol/x402";
import { isHex, pad } from "viem";
import type { Hex } from "viem";
import {
  BASE_SEPOLIA,
  STELLAR_TESTNET,
  baseSepolia,
  buildWithdrawal,
  fastTransferFeeBps,
  feeBump,
  maxFeeFor,
  mintAndForward,
  signTransaction,
  submit,
  usdcBalance,
  waitForAttestation,
  xlmBalance,
} from "../src/index.ts";
import type { AttestedMessage, IrisDeps } from "../src/index.ts";

type Saved = Readonly<{
  owner: string;
  index: number;
  walletId: string;
  receivingAddress: Hex;
  recipient: string;
  leg: Readonly<{ domain: number; amount: string; maxFee: string; feeBps: number }>;
  withdrawal?: Readonly<{
    unsignedXdr: string;
    signedXdr: string;
    feeBumpXdr: string;
    feeSource: string;
    hash: string;
    ledger: number;
    ownerXlmBefore: string;
    ownerXlmAfter: string;
  }>;
  message?: AttestedMessage;
  delivery?: Readonly<{ hash: Hex; relayer: Hex; outcome?: string }>;
  burn?: AttestedMessage;
  mint?: Readonly<{
    hash: string;
    ledger: number;
    recipientUsdcBefore: string;
    recipientUsdcAfter: string;
  }>;
}>;

const ENV_FILE = new URL("../.env", import.meta.url);
const ONE_USDC = 1_000_000n;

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

const need = (name: string): string => {
  const value = process.env[name];
  if (!value) {
    fail(`${name} is not set. Put it in packages/relayer/.env (see the README).`);
  }
  return value;
};

function fail(message: string): never {
  console.error(`\n✗ ${message}`);
  process.exit(1);
}

function unwrap<T, E extends { readonly message: string }>(result: Result<T, E>): T {
  return result.isOk() ? result.value : fail(result.error.message);
}

const owner = Keypair.fromSecret(need("OWNER_SECRET"));
const feeSource = Keypair.fromSecret(need("RELAYER_STELLAR_SECRET"));
const evmKey = need("RELAYER_EVM_PRIVATE_KEY");
if (!isHex(evmKey)) {
  fail("RELAYER_EVM_PRIVATE_KEY must be 0x-prefixed hex");
}
const evm = baseSepolia(evmKey, process.env.BASE_SEPOLIA_RPC_URL || BASE_SEPOLIA.rpcUrl);
const server = new rpc.Server(STELLAR_TESTNET.rpcUrl);
const iris: IrisDeps = {
  fetch: (url) => fetch(url),
  sleep: async (ms) => {
    await sleep(ms);
  },
  now: Date.now,
};

const outFile = new URL(`../${args.out}`, import.meta.url);
const isSaved = (value: unknown): value is Saved =>
  typeof value === "object" &&
  value !== null &&
  "owner" in value &&
  typeof value.owner === "string" &&
  "walletId" in value &&
  "leg" in value;
const read = (): Saved | undefined => {
  if (!existsSync(outFile)) {
    return undefined;
  }
  const saved: unknown = JSON.parse(readFileSync(outFile, "utf8"));
  return isSaved(saved) ? saved : fail(`${args.out} isn't a saved Withdrawal`);
};
const save = (state: Saved) => {
  mkdirSync(new URL(".", outFile), { recursive: true });
  writeFileSync(outFile, `${JSON.stringify(state, null, 2)}\n`);
};

const index = Number(args.index);
const id = walletId(owner.publicKey(), index);
const fundedAt = receivingAddress(id);
const recipient = args.recipient ?? owner.publicKey();

let state: Saved = read() ?? (await quote());
if (state.owner !== owner.publicKey() || state.index !== index) {
  fail(`${args.out} belongs to ${state.owner} #${state.index}; pass another --out to start over`);
}
console.log(`Owner             ${state.owner}`);
console.log(`Unified Wallet    ${state.walletId} (#${state.index})`);
console.log(`Receiving address ${state.receivingAddress}`);
console.log(`Recipient         ${state.recipient}`);
console.log(
  `Leg               ${state.leg.amount} USDC subunits from Base Sepolia, max fee ${state.leg.maxFee} (${state.leg.feeBps} bps)`,
);

async function quote(): Promise<Saved> {
  const balance = unwrap(await evm.usdcBalance(fundedAt));
  const amount = args.amount === undefined ? balance : BigInt(args.amount);
  if (amount < ONE_USDC || amount > balance) {
    fail(
      `${fundedAt} holds ${balance} USDC subunits on Base Sepolia, and a Leg needs at least ${ONE_USDC} and at most the balance. Fund it from https://faucet.circle.com first.`,
    );
  }
  if (StrKey.isValidEd25519PublicKey(recipient) || StrKey.isValidMed25519PublicKey(recipient)) {
    const trustline = unwrap(await usdcBalance(server, recipient));
    if (trustline === undefined) {
      fail(`${recipient} has no USDC trustline, so mint_and_forward would fail. Add one first.`);
    }
  }
  const feeBps = unwrap(
    await fastTransferFeeBps(fetch, BASE_SEPOLIA.domain, STELLAR_TESTNET.domain),
  );
  const state: Saved = {
    owner: owner.publicKey(),
    index,
    walletId: id,
    receivingAddress: fundedAt,
    recipient,
    leg: {
      domain: BASE_SEPOLIA.domain,
      amount: amount.toString(),
      maxFee: maxFeeFor(amount, feeBps).toString(),
      feeBps,
    },
  };
  save(state);
  return state;
}

if (state.withdrawal === undefined) {
  console.log("\n1. Build the unsigned RayRouter.withdraw transaction");
  const unsigned = unwrap(
    await buildWithdrawal(server, {
      owner: state.owner,
      index: state.index,
      recipient: state.recipient,
      legs: [
        {
          domain: state.leg.domain,
          amount: BigInt(state.leg.amount),
          maxFee: BigInt(state.leg.maxFee),
        },
      ],
    }),
  );
  const unsignedXdr = unsigned.toXDR();
  console.log(`   ${unsignedXdr}`);

  console.log("2. The Owner signs it");
  const signedXdr = signTransaction(unsignedXdr, owner);

  console.log(`3. Ray's fee account ${feeSource.publicKey()} fee-bumps and submits it`);
  const bumped = unwrap(feeBump(signedXdr, feeSource));
  const ownerXlmBefore = unwrap(await xlmBalance(server, state.owner));
  const sent = unwrap(await submit(server, bumped));
  const ownerXlmAfter = unwrap(await xlmBalance(server, state.owner));
  state = {
    ...state,
    withdrawal: {
      unsignedXdr,
      signedXdr,
      feeBumpXdr: bumped.toXDR(),
      feeSource: feeSource.publicKey(),
      hash: sent.hash,
      ledger: sent.ledger,
      ownerXlmBefore: ownerXlmBefore.toString(),
      ownerXlmAfter: ownerXlmAfter.toString(),
    },
  };
  save(state);
}
const withdrawal = state.withdrawal ?? fail("The Withdrawal wasn't saved");
console.log(`   Stellar ${withdrawal.hash} in ledger ${withdrawal.ledger}`);
console.log(
  `   Owner XLM ${withdrawal.ownerXlmBefore} → ${withdrawal.ownerXlmAfter} stroops: ${withdrawal.ownerXlmBefore === withdrawal.ownerXlmAfter ? "paid no fee" : "PAID A FEE"}`,
);

if (state.message === undefined) {
  console.log("4. Poll Iris for the message from Stellar");
  const messages = unwrap(
    await waitForAttestation(iris, {
      sourceDomain: STELLAR_TESTNET.domain,
      txHash: withdrawal.hash,
    }),
  );
  const [message] = messages;
  const rayRouter = `0x${Buffer.from(StrKey.decodeContract(STELLAR_TESTNET.rayRouter)).toString("hex")}`;
  if (
    messages.length !== 1 ||
    message === undefined ||
    message.header.destinationDomain !== BASE_SEPOLIA.domain ||
    message.header.sender !== rayRouter ||
    message.header.recipient !== pad(RAY_FACTORY, { size: 32 }).toLowerCase()
  ) {
    fail(
      `Iris attested messages that aren't one Leg from RayRouter to RayFactory: ${JSON.stringify(messages)}`,
    );
  }
  state = { ...state, message };
  save(state);
}
const message = state.message ?? fail("The message wasn't saved");
console.log(`   nonce ${message.header.nonce}`);

if (state.delivery === undefined) {
  console.log(`   receiveMessage on Base Sepolia from ${evm.relayer}`);
  if (unwrap(await evm.isDelivered(message))) {
    fail(
      `Message ${message.header.nonce} was already delivered. Find its receiveMessage transaction and add it to ${args.out}.`,
    );
  }
  state = {
    ...state,
    delivery: { hash: unwrap(await evm.deliver(message)), relayer: evm.relayer },
  };
  save(state);
}
const delivery = state.delivery ?? fail("The delivery wasn't saved");
const outcome = unwrap(await evm.legOutcome(delivery.hash, state.receivingAddress));
console.log(`   Base Sepolia ${delivery.hash}: Leg ${outcome.status}`);
state = { ...state, delivery: { ...delivery, outcome: outcome.status } };
save(state);
if (outcome.status === "failed") {
  fail(
    `The Leg failed: it asked for ${outcome.amount} and the Receiving address held ${outcome.balance}. Nothing moved.`,
  );
}

if (state.burn === undefined) {
  console.log("5. Poll Iris for the burn and call mint_and_forward");
  const [burn] = unwrap(
    await waitForAttestation(iris, { sourceDomain: BASE_SEPOLIA.domain, txHash: delivery.hash }),
  );
  if (burn === undefined) {
    fail(`Iris attested no burn for ${delivery.hash}`);
  }
  state = { ...state, burn };
  save(state);
}
const burn = state.burn ?? fail("The burn wasn't saved");

if (state.mint === undefined) {
  const before = unwrap(await usdcBalance(server, state.recipient)) ?? 0n;
  const minted = unwrap(await mintAndForward(server, feeSource, burn));
  const after = unwrap(await usdcBalance(server, state.recipient)) ?? 0n;
  state = {
    ...state,
    mint: {
      hash: minted.hash,
      ledger: minted.ledger,
      recipientUsdcBefore: before.toString(),
      recipientUsdcAfter: after.toString(),
    },
  };
  save(state);
}
const mint = state.mint ?? fail("The mint wasn't saved");
console.log(`   Stellar ${mint.hash}`);
console.log(
  `   ${state.recipient} USDC ${mint.recipientUsdcBefore} → ${mint.recipientUsdcAfter} (Stellar subunits, 7 decimals)`,
);
console.log(`\nDone. Saved packages/relayer/${args.out}`);
