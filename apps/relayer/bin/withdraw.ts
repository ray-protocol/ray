import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { createIris } from "@rayprotocol/circle/iris";
import { STELLAR_TESTNET, evmTestnet, explorerTransaction } from "@rayprotocol/core/chains";
import type { EvmChainName } from "@rayprotocol/core/chains";
import {
  createWithdrawalService,
  isSameWithdrawal,
  legStatus,
  stellarLegStatus,
  withdrawalStatus,
} from "@rayprotocol/core/withdrawals";
import type { EvmChainClient, LegQuote } from "@rayprotocol/core/withdrawals";
import { createEvmChainClient } from "@rayprotocol/evm/chain-client";
import { createStellarClient, stellarSigner } from "@rayprotocol/stellar/client";
import type { Result } from "better-result";
import { parseLegArgs } from "./leg-args.ts";
import { loadProgress, saveProgress } from "./progress-file.ts";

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

const rpcUrlVariable = (chain: EvmChainName) =>
  `${chain.toUpperCase().replaceAll("-", "_")}_RPC_URL`;

const owner = unwrap(stellarSigner("OWNER_SECRET", need("OWNER_SECRET")));
const evmPrivateKey = need("RELAYER_EVM_PRIVATE_KEY");
const chainClient = (chain: EvmChainName): EvmChainClient =>
  unwrap(
    createEvmChainClient({
      chain,
      privateKey: evmPrivateKey,
      rpcUrl: process.env[rpcUrlVariable(chain)] || evmTestnet(chain).publicRpcUrl,
    }),
  );

const withdrawals = createWithdrawalService({
  now: Date.now,
  chains: {
    "base-sepolia": chainClient("base-sepolia"),
    "arbitrum-sepolia": chainClient("arbitrum-sepolia"),
    "arc-testnet": chainClient("arc-testnet"),
  },
  stellar: unwrap(
    createStellarClient({
      feeSourceSecret: need("RELAYER_STELLAR_SECRET"),
      sleep: async (ms) => {
        await sleep(ms);
      },
    }),
  ),
  attestations: createIris({
    sleep: async (ms) => {
      await sleep(ms);
    },
    now: Date.now,
  }),
  log: (line) => console.log(line),
});

const index = Number(args.index);
if (!Number.isInteger(index) || index < 0 || index > 0xff_ff_ff_ff) {
  fail(`--index must be a Unified Wallet number from 0 to ${0xff_ff_ff_ff}, got ${args.index}`);
}
const legs = unwrap(parseLegArgs(args.leg));
const outFile = resolve(import.meta.dirname, "..", args.out);
const save = (progress: Parameters<typeof saveProgress>[1]) => saveProgress(outFile, progress);

const describeLeg = (leg: LegQuote) => {
  const { balance = leg.amount } = leg;
  const short =
    BigInt(leg.amount) > BigInt(balance)
      ? `, holds only ${balance}, so this Leg will fail and its money stays`
      : "";
  return `${evmTestnet(leg.chain).name.padEnd(17)} ${leg.amount} USDC subunits, max fee ${leg.maxFee} (${leg.feeBps ?? "?"} bps)${short}`;
};

const resumed = unwrap(loadProgress(outFile, { owner: owner.publicKey, index }));
if (resumed !== undefined && !isSameWithdrawal(resumed, { legs, recipient: args.recipient })) {
  fail(
    `${outFile} already holds a Withdrawal with other values; pass another --out to start a new one, or run again with no --leg and --recipient to resume it`,
  );
}
const progress =
  resumed ??
  unwrap(
    await withdrawals.quote({
      owner: owner.publicKey,
      index,
      recipient: args.recipient ?? owner.publicKey,
      legs,
    }),
  );
save(progress);
console.log(`Owner             ${progress.owner}`);
console.log(`Unified Wallet    ${progress.walletId} (#${progress.index})`);
console.log(`Receiving address ${progress.receivingAddress}`);
console.log(`Recipient         ${progress.recipient}`);
if (progress.stellarLeg !== undefined) {
  console.log(
    `Leg               ${STELLAR_TESTNET.name.padEnd(17)} ${progress.stellarLeg.amount} USDC subunits (7 decimals), no max fee`,
  );
}
for (const leg of progress.legs) {
  console.log(`Leg               ${describeLeg(leg)}`);
}
console.log("");

const { progress: landed, stuck } = unwrap(
  await withdrawals.run(progress, { sign: owner.sign, save }),
);

const { withdrawal, stellarLeg } = landed;
const status = withdrawalStatus(landed.legs, stellarLeg);
console.log(`\nStellar withdraw  ${withdrawal.hash} (ledger ${withdrawal.ledger})`);
if (stellarLeg !== undefined) {
  console.log(`\n${STELLAR_TESTNET.name}: ${stellarLegStatus(stellarLeg)}`);
  if (stellarLeg.stage === "failed") {
    console.log(
      `  asked for ${stellarLeg.amount}, held ${stellarLeg.failure.balance}; nothing moved (${stellarLeg.failure.reason})`,
    );
  }
}
for (const leg of landed.legs) {
  const chain = evmTestnet(leg.chain);
  console.log(`\n${chain.name}: ${legStatus(leg)}`);
  if ("delivery" in leg) {
    console.log(`  receiveMessage  ${explorerTransaction(chain, leg.delivery.hash)}`);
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
console.log(`Withdrawal        ${status}`);
console.log(`Saved             ${outFile}`);
if (stuck.length > 0) {
  fail(
    `${stuck.map(({ message }) => message).join("\n  ")}\nRun again to carry on from ${outFile}.`,
  );
}
if (withdrawal.ownerXlmBefore !== withdrawal.ownerXlmAfter) {
  fail("The Owner's XLM balance changed, so the Owner paid a fee.");
}
if (status !== "Done") {
  fail(`The Withdrawal is ${status}.`);
}
