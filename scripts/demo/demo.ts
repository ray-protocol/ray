import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { EVM_TESTNETS } from "@rayprotocol/core/chains";
import { checkQuote } from "@rayprotocol/core/relayer";
import type { WithdrawalView } from "@rayprotocol/core/relayer";
import { UNIFIED_WALLETS_PER_OWNER, receivingAddress, walletId } from "@rayprotocol/core/wallets";
import { createRelayerClient } from "@rayprotocol/relayer-client/client";
import { stellarSigner } from "@rayprotocol/stellar/client";
import type { Result } from "better-result";
import { evidenceRows, isFinished, parsePaymentsJson } from "./evidence.ts";
import type { Evidence } from "./evidence.ts";
import { localApiKey } from "./local-api-key.ts";
import { answers, runToEnd, startInBackground, stopAll, waitFor } from "./processes.ts";
import type { Command } from "./processes.ts";

const ROOT = resolve(import.meta.dirname, "../..");
const DEMO_ENV = join(import.meta.dirname, ".env");
const RELAYER_ENV = join(ROOT, "apps/relayer/.env");
const PAYMENTS_FILE = join(import.meta.dirname, "results/payments.json");
const RUN_FILE = join(import.meta.dirname, "results/run.json");
const FACILITATOR_URL = "http://localhost:8787";
const RELAYER_URL = "http://localhost:8788";
const PAID_API_URL = "http://localhost:4021/weather";
const STARTUP_MS = 180_000;
const WITHDRAWAL_MS = 20 * 60_000;
const POLL_MS = 5000;

process.on("exit", stopAll);
process.on("SIGINT", () => process.exit(130));
process.on("SIGTERM", () => process.exit(143));

for (const file of [DEMO_ENV, RELAYER_ENV]) {
  if (existsSync(file)) {
    process.loadEnvFile(file);
  }
}

const { values: args } = parseArgs({
  options: {
    index: { type: "string", default: "0" },
    price: { type: "string", default: "$1" },
  },
});

function fail(message: string): never {
  console.error(`\n✗ ${message}`);
  return process.exit(1);
}

function unwrap<T, E extends { readonly message: string }>(result: Result<T, E>): T {
  return result.isOk() ? result.value : fail(result.error.message);
}

const heading = (text: string) => console.log(`\n▸ ${text}`);

const owner = unwrap(
  stellarSigner(
    "OWNER_SECRET",
    process.env.OWNER_SECRET || fail("OWNER_SECRET is not set. Put it in apps/relayer/.env."),
  ),
);
const index = Number(args.index);
if (!Number.isInteger(index) || index < 0 || index >= UNIFIED_WALLETS_PER_OWNER) {
  fail(
    `--index must be a Unified Wallet number from 0 to ${UNIFIED_WALLETS_PER_OWNER - 1}, got ${args.index}`,
  );
}
const wallet = walletId(owner.publicKey, index);
const receiving = receivingAddress(wallet);

console.log(`Owner             ${owner.publicKey}`);
console.log(`Unified Wallet    ${wallet} (#${index})`);
console.log(`Receiving address ${receiving}`);
console.log(`Price per payment ${args.price}`);

heading("Local database");
unwrap(
  await runToEnd({
    name: "db:migrate:local",
    command: "vp",
    args: ["run", "db:migrate:local"],
    cwd: ROOT,
  }),
);
const { apiKey, issued } = unwrap(await localApiKey(owner.publicKey, process.env.RAY_API_KEY));
if (issued) {
  writeFileSync(DEMO_ENV, `RAY_API_KEY=${apiKey}\n`, { mode: 0o600 });
  console.log(`Issued an API key for the Owner and saved it in ${DEMO_ENV}`);
} else {
  console.log(`Using the Owner's API key from ${DEMO_ENV}`);
}

async function serve(command: Command, url: string, ready: (status: number) => boolean) {
  if (await answers(url, ready)) {
    console.log(`${command.name} already answers on ${url}`);
    return;
  }
  const log = join(tmpdir(), `ray-demo-${command.name.toLowerCase().replaceAll(" ", "-")}.log`);
  const child = startInBackground(command, log);
  unwrap(
    await waitFor(command.name, () => answers(url, ready), {
      stopped: () => child.exitCode !== null,
      timeoutMs: STARTUP_MS,
      log,
    }),
  );
  console.log(`${command.name} answers on ${url} (output in ${log})`);
}

heading("Facilitator, Relayer and the Seller's paid API");
await serve(
  { name: "Facilitator", command: "vp", args: ["run", "dev"], cwd: join(ROOT, "apps/facilitator") },
  `${FACILITATOR_URL}/health`,
  (status) => status === 200,
);
await serve(
  { name: "Relayer", command: "vp", args: ["run", "dev"], cwd: join(ROOT, "apps/relayer") },
  `${RELAYER_URL}/health`,
  (status) => status === 200,
);
if (await answers(PAID_API_URL, () => true)) {
  fail(
    `Something already answers on ${PAID_API_URL}. Stop it, so that the demo's paid API pays ${wallet}.`,
  );
}
await serve(
  {
    name: "Paid API",
    command: "vp",
    args: ["run", "start"],
    cwd: join(ROOT, "examples/paid-api"),
    env: { WALLET_ID: wallet, RAY_API_KEY: apiKey, PRICE: args.price, FACILITATOR_URL },
  },
  PAID_API_URL,
  (status) => status === 402,
);

heading("The Buyer pays on every chain");
rmSync(PAYMENTS_FILE, { force: true });
unwrap(
  await runToEnd({
    name: "Buyer",
    command: "vp",
    args: ["run", "buy", "--allow-code", "--out", PAYMENTS_FILE],
    cwd: join(ROOT, "examples/buyer"),
    env: { API_URL: PAID_API_URL },
  }),
);
const payments = unwrap(parsePaymentsJson(readFileSync(PAYMENTS_FILE, "utf8")));

heading("The Owner withdraws from every chain to Stellar");
const relayer = createRelayerClient({ baseUrl: RELAYER_URL });
const quote = unwrap(
  checkQuote(
    unwrap(
      await relayer.quote({
        owner: owner.publicKey,
        index,
        recipient: owner.publicKey,
        legs: EVM_TESTNETS.map(({ slug }) => ({ chain: slug, amount: undefined })),
      }),
    ),
  ),
);
const [warning] = quote.warnings;
if (warning !== undefined) {
  fail(warning.message);
}
for (const leg of quote.legs) {
  console.log(`${leg.name.padEnd(17)} ${leg.amount} USDC subunits, max fee ${leg.maxFee}`);
}
const submitted = unwrap(await relayer.submit(unwrap(await owner.sign(quote.transaction))));
console.log(`RayController.withdraw ${submitted.withdraw.url}`);

const describe = (view: WithdrawalView) =>
  `${view.status}: ${view.legs.map((leg) => `${leg.name} ${leg.status}`).join(", ")}`;

async function follow(id: string, deadline: number, last: string): Promise<WithdrawalView> {
  const view = unwrap(await relayer.status(id));
  const now = describe(view);
  if (now !== last) {
    console.log(now);
  }
  if (isFinished(view)) {
    return view;
  }
  if (Date.now() > deadline) {
    return fail(
      `The Withdrawal is still ${now} after ${WITHDRAWAL_MS / 60_000} minutes. Follow it at ${RELAYER_URL}/withdrawals/${id}`,
    );
  }
  await sleep(POLL_MS);
  return follow(id, deadline, now);
}

const withdrawal = await follow(submitted.id, Date.now() + WITHDRAWAL_MS, "");

const evidence: Evidence = {
  ranAt: new Date().toISOString(),
  owner: owner.publicKey,
  index,
  walletId: wallet,
  receivingAddress: receiving,
  price: args.price,
  payments,
  withdrawal,
};
mkdirSync(join(import.meta.dirname, "results"), { recursive: true });
writeFileSync(RUN_FILE, `${JSON.stringify(evidence, null, 2)}\n`);

heading("Every transaction");
for (const row of evidenceRows(evidence)) {
  console.log(`${row.step.padEnd(40)} ${row.chain.padEnd(17)} ${row.url}`);
}
console.log(`\nWithdrawal ${withdrawal.status}. Saved ${RUN_FILE}`);
if (withdrawal.status !== "Done") {
  fail(withdrawal.note ?? `The Withdrawal is ${withdrawal.status}.`);
}
