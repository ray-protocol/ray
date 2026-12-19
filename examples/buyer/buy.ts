import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { decodePaymentRequiredHeader } from "@x402/core/http";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { decodePaymentResponseHeader, wrapFetchWithPayment, x402Client } from "@x402/fetch";
import { createPublicClient, erc20Abi, http, isAddress, isHex } from "viem";
import type { Address, Chain, Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { arbitrumSepolia, arcTestnet, baseSepolia } from "viem/chains";

const ENV_FILE = new URL(".env", import.meta.url);

const CHAINS = {
  "base-sepolia": {
    network: "eip155:84532",
    chain: baseSepolia,
    explorer: "https://sepolia.basescan.org/tx/",
  },
  "arbitrum-sepolia": {
    network: "eip155:421614",
    chain: arbitrumSepolia,
    explorer: "https://sepolia.arbiscan.io/tx/",
  },
  "arc-testnet": {
    network: "eip155:5042002",
    chain: arcTestnet,
    explorer: "https://testnet.arcscan.app/tx/",
  },
} as const satisfies Record<string, { network: string; chain: Chain; explorer: string }>;

type ChainName = keyof typeof CHAINS;

type Payment = Readonly<{
  network: string;
  url: string;
  buyer: Address;
  payTo: Address;
  asset: Address;
  amount: string;
  codeBefore: Hex;
  codeAfter: Hex;
  balanceBefore: string;
  balanceAfter: string;
  transaction: Hex;
  blockNumber: string;
  explorer: string;
  paidAt: string;
}>;

if (existsSync(ENV_FILE)) {
  process.loadEnvFile(ENV_FILE);
}

const { values: args } = parseArgs({
  options: {
    url: { type: "string", default: process.env.API_URL ?? "http://localhost:4021/weather" },
    chain: { type: "string", multiple: true },
    "allow-code": { type: "boolean", default: false },
    out: { type: "string", default: "results/payments.json" },
  },
});

function fail(message: string): never {
  console.error(`\n✗ ${message}`);
  return process.exit(1);
}

const isChainName = (name: string): name is ChainName => Object.hasOwn(CHAINS, name);

const key = process.env.BUYER_PRIVATE_KEY ?? "";
const account = isHex(key, { strict: true })
  ? privateKeyToAccount(key)
  : fail("BUYER_PRIVATE_KEY is not a 0x private key. Put it in examples/buyer/.env.");

const chains = (args.chain ?? Object.keys(CHAINS)).map((name) =>
  isChainName(name)
    ? name
    : fail(`--chain must be one of ${Object.keys(CHAINS).join(", ")}, got ${name}`),
);

async function pay(name: ChainName): Promise<Payment> {
  const { network, chain, explorer } = CHAINS[name];
  const reader = createPublicClient({ chain, transport: http() });

  const unpaid = await fetch(args.url);
  const header = unpaid.headers.get("PAYMENT-REQUIRED");
  if (unpaid.status !== 402 || header === null) {
    return fail(`${args.url} answered ${unpaid.status}, not 402 with a PAYMENT-REQUIRED header`);
  }
  const option = decodePaymentRequiredHeader(header).accepts.find((o) => o.network === network);
  if (option === undefined || !isAddress(option.payTo) || !isAddress(option.asset)) {
    return fail(`${args.url} offers no way to pay on ${chain.name}`);
  }
  const { payTo, asset, amount } = option;
  const balanceOf = () =>
    reader.readContract({
      address: asset,
      abi: erc20Abi,
      functionName: "balanceOf",
      args: [payTo],
    });

  if (!/^[0-9]+$/.test(amount)) {
    return fail(`${args.url} asks for ${amount} on ${chain.name}, which isn't a USDC amount`);
  }
  const codeBefore = (await reader.getCode({ address: payTo })) ?? "0x";
  if (codeBefore !== "0x" && !args["allow-code"]) {
    return fail(
      `${payTo} already has code on ${chain.name}. Day-1 check 4 pays an address with none, so pass --allow-code to pay it anyway`,
    );
  }
  const balanceBefore = await balanceOf();
  console.log(
    `\n${chain.name}: paying ${amount} to ${payTo}, which has ${codeBefore === "0x" ? "no code" : "code"}`,
  );

  const client = new x402Client().register(network, new ExactEvmScheme(account));
  const paid = await wrapFetchWithPayment(fetch, client)(args.url);
  const receipt = paid.headers.get("PAYMENT-RESPONSE");
  if (!paid.ok || receipt === null) {
    return fail(`The paid request answered ${paid.status}: ${await paid.text()}`);
  }
  const settled = decodePaymentResponseHeader(receipt);
  if (!settled.success || !isHex(settled.transaction)) {
    return fail(`The payment didn't settle: ${JSON.stringify(settled)}`);
  }
  console.log(`  ${paid.status} ${await paid.text()}`);

  const mined = await reader.waitForTransactionReceipt({ hash: settled.transaction });
  const balanceAfter = await balanceOf();
  const codeAfter = (await reader.getCode({ address: payTo })) ?? "0x";
  if (mined.status !== "success" || balanceAfter - balanceBefore !== BigInt(amount)) {
    return fail(
      `${settled.transaction} has status ${mined.status} and moved ${balanceAfter - balanceBefore}, not ${amount}`,
    );
  }
  console.log(`  settled in ${explorer}${settled.transaction}`);

  return {
    network,
    url: args.url,
    buyer: account.address,
    payTo,
    asset,
    amount,
    codeBefore,
    codeAfter,
    balanceBefore: balanceBefore.toString(),
    balanceAfter: balanceAfter.toString(),
    transaction: settled.transaction,
    blockNumber: mined.blockNumber.toString(),
    explorer: `${explorer}${settled.transaction}`,
    paidAt: new Date().toISOString(),
  };
}

const resultsFile = resolve(import.meta.dirname, args.out);
mkdirSync(dirname(resultsFile), { recursive: true });
const saved: unknown = existsSync(resultsFile) ? JSON.parse(readFileSync(resultsFile, "utf8")) : {};
const results = typeof saved === "object" && saved !== null ? { ...saved } : {};
for (const name of chains) {
  const payment = await pay(name);
  Object.assign(results, { [name]: payment });
  writeFileSync(resultsFile, `${JSON.stringify(results, null, 2)}\n`);
}
console.log(`\nSaved to ${resultsFile}`);
