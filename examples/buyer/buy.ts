import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  Address as StellarAddress,
  BASE_FEE,
  Contract,
  Keypair,
  Networks,
  StrKey,
  TransactionBuilder,
  rpc,
  scValToNative,
} from "@stellar/stellar-sdk";
import { decodePaymentRequiredHeader } from "@x402/core/http";
import type { PaymentRequirements } from "@x402/core/types";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import { decodePaymentResponseHeader, wrapFetchWithPayment, x402Client } from "@x402/fetch";
import { ExactStellarScheme, createEd25519Signer } from "@x402/stellar";
import { Result } from "better-result";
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

const STELLAR_TESTNET = {
  name: "stellar-testnet",
  title: "Stellar testnet",
  network: "stellar:testnet",
  rpcUrl: "https://soroban-testnet.stellar.org",
  passphrase: Networks.TESTNET,
  explorer: "https://stellar.expert/explorer/testnet/tx/",
} as const;

const stellarRpc = new rpc.Server(STELLAR_TESTNET.rpcUrl);

type EvmChainName = keyof typeof CHAINS;

type ChainName = EvmChainName | typeof STELLAR_TESTNET.name;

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

type StellarPayment = Readonly<{
  network: string;
  url: string;
  buyer: string;
  payTo: string;
  asset: string;
  amount: string;
  contractBefore: string | null;
  contractAfter: string | null;
  balanceBefore: string;
  balanceAfter: string;
  transaction: string;
  ledger: number;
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

const isEvmChainName = (name: string): name is EvmChainName => Object.hasOwn(CHAINS, name);

const CHAIN_NAMES = [...Object.keys(CHAINS), STELLAR_TESTNET.name];

const chains = (args.chain ?? Object.keys(CHAINS)).map((name): ChainName =>
  isEvmChainName(name) || name === STELLAR_TESTNET.name
    ? name
    : fail(`--chain must be one of ${CHAIN_NAMES.join(", ")}, got ${name}`),
);

function evmAccount() {
  const key = process.env.BUYER_PRIVATE_KEY ?? "";
  return isHex(key, { strict: true })
    ? privateKeyToAccount(key)
    : fail("BUYER_PRIVATE_KEY is not a 0x private key. Put it in examples/buyer/.env.");
}

function stellarSecret(): string {
  const secret = process.env.BUYER_STELLAR_SECRET ?? "";
  return StrKey.isValidEd25519SecretSeed(secret)
    ? secret
    : fail("BUYER_STELLAR_SECRET is not an S… secret key. Put it in examples/buyer/.env.");
}

async function offerOn(network: string, title: string): Promise<PaymentRequirements> {
  const unpaid = await fetch(args.url);
  const header = unpaid.headers.get("PAYMENT-REQUIRED");
  if (unpaid.status !== 402 || header === null) {
    return fail(`${args.url} answered ${unpaid.status}, not 402 with a PAYMENT-REQUIRED header`);
  }
  const option = decodePaymentRequiredHeader(header).accepts.find((o) => o.network === network);
  if (option === undefined) {
    return fail(`${args.url} offers no way to pay on ${title}`);
  }
  if (!/^[0-9]+$/.test(option.amount)) {
    return fail(`${args.url} asks for ${option.amount} on ${title}, which isn't a USDC amount`);
  }
  return option;
}

async function payWith(paidFetch: typeof fetch): Promise<string> {
  const paid = await paidFetch(args.url);
  const receipt = paid.headers.get("PAYMENT-RESPONSE");
  if (!paid.ok || receipt === null) {
    return fail(`The paid request answered ${paid.status}: ${await paid.text()}`);
  }
  const settled = decodePaymentResponseHeader(receipt);
  if (!settled.success || settled.transaction === "") {
    return fail(`The payment didn't settle: ${JSON.stringify(settled)}`);
  }
  console.log(`  ${paid.status} ${await paid.text()}`);
  return settled.transaction;
}

async function pay(name: EvmChainName): Promise<Payment> {
  const { network, chain, explorer } = CHAINS[name];
  const reader = createPublicClient({ chain, transport: http() });
  const account = evmAccount();

  const option = await offerOn(network, chain.name);
  if (!isAddress(option.payTo) || !isAddress(option.asset)) {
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
  const transaction = await payWith(wrapFetchWithPayment(fetch, client));
  if (!isHex(transaction)) {
    return fail(`The payment settled in ${transaction}, which isn't a transaction hash`);
  }

  const mined = await reader.waitForTransactionReceipt({ hash: transaction });
  const balanceAfter = await balanceOf();
  const codeAfter = (await reader.getCode({ address: payTo })) ?? "0x";
  if (mined.status !== "success" || balanceAfter - balanceBefore !== BigInt(amount)) {
    return fail(
      `${transaction} has status ${mined.status} and moved ${balanceAfter - balanceBefore}, not ${amount}`,
    );
  }
  console.log(`  settled in ${explorer}${transaction}`);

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
    transaction,
    blockNumber: mined.blockNumber.toString(),
    explorer: `${explorer}${transaction}`,
    paidAt: new Date().toISOString(),
  };
}

async function contractWasmHash(address: string): Promise<string | null> {
  const wasm = await stellarRpc.getContractWasmByContractId(address).then(
    (code) => Result.ok(code),
    (error: unknown) => Result.err(error),
  );
  if (wasm.isOk()) {
    return createHash("sha256").update(wasm.value).digest("hex");
  }
  const { error } = wasm;
  if (typeof error === "object" && error !== null && "code" in error && error.code === 404) {
    return null;
  }
  return fail(`The contract at ${address} couldn't be read: ${JSON.stringify(error)}`);
}

async function stellarBalance(source: string, asset: string, address: string): Promise<bigint> {
  const read = new TransactionBuilder(await stellarRpc.getAccount(source), {
    fee: BASE_FEE,
    networkPassphrase: STELLAR_TESTNET.passphrase,
  })
    .addOperation(new Contract(asset).call("balance", new StellarAddress(address).toScVal()))
    .setTimeout(30)
    .build();
  const simulated = await stellarRpc.simulateTransaction(read);
  if (!rpc.Api.isSimulationSuccess(simulated) || simulated.result === undefined) {
    return fail(`The USDC balance of ${address} couldn't be read on ${STELLAR_TESTNET.title}`);
  }
  const balance: unknown = scValToNative(simulated.result.retval);
  return typeof balance === "bigint"
    ? balance
    : fail(`The USDC balance of ${address} is ${String(balance)}, not a number`);
}

async function payOnStellar(): Promise<StellarPayment> {
  const { network, title, explorer } = STELLAR_TESTNET;
  const secret = stellarSecret();
  const buyer = Keypair.fromSecret(secret).publicKey();

  const option = await offerOn(network, title);
  if (!StrKey.isValidContract(option.payTo) || !StrKey.isValidContract(option.asset)) {
    return fail(`${args.url} offers no C… payTo and USDC contract on ${title}`);
  }
  const { payTo, asset, amount } = option;
  const contractBefore = await contractWasmHash(payTo);
  if (contractBefore !== null && !args["allow-code"]) {
    return fail(
      `${payTo} already has a contract on ${title}. Pass --allow-code to pay it anyway, or pay a Stellar Receiving address with none`,
    );
  }
  const balanceBefore = await stellarBalance(buyer, asset, payTo);
  console.log(
    `\n${title}: paying ${amount} to ${payTo}, which has ${contractBefore === null ? "no contract" : "a contract"}`,
  );

  const client = new x402Client().register(
    network,
    new ExactStellarScheme(createEd25519Signer(secret, network)),
  );
  const transaction = await payWith(wrapFetchWithPayment(fetch, client));

  const landed = await stellarRpc.pollTransaction(transaction, { attempts: 30 });
  const balanceAfter = await stellarBalance(buyer, asset, payTo);
  if (
    landed.status !== rpc.Api.GetTransactionStatus.SUCCESS ||
    balanceAfter - balanceBefore !== BigInt(amount)
  ) {
    return fail(
      `${transaction} has status ${landed.status} and moved ${balanceAfter - balanceBefore}, not ${amount}`,
    );
  }
  console.log(`  settled in ${explorer}${transaction}`);

  return {
    network,
    url: args.url,
    buyer,
    payTo,
    asset,
    amount,
    contractBefore,
    contractAfter: await contractWasmHash(payTo),
    balanceBefore: balanceBefore.toString(),
    balanceAfter: balanceAfter.toString(),
    transaction,
    ledger: landed.ledger,
    explorer: `${explorer}${transaction}`,
    paidAt: new Date().toISOString(),
  };
}

const resultsFile = resolve(import.meta.dirname, args.out);
mkdirSync(dirname(resultsFile), { recursive: true });
const saved: unknown = existsSync(resultsFile) ? JSON.parse(readFileSync(resultsFile, "utf8")) : {};
const results = typeof saved === "object" && saved !== null ? { ...saved } : {};
for (const name of chains) {
  const payment = name === STELLAR_TESTNET.name ? await payOnStellar() : await pay(name);
  Object.assign(results, { [name]: payment });
  writeFileSync(resultsFile, `${JSON.stringify(results, null, 2)}\n`);
}
console.log(`\nSaved to ${resultsFile}`);
