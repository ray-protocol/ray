import type { xdr } from "@stellar/stellar-sdk";
import {
  Account,
  Address,
  Asset,
  BASE_FEE,
  Contract,
  Horizon,
  Keypair,
  Operation,
  TransactionBuilder,
  rpc,
  scValToNative,
} from "@stellar/stellar-sdk";
import { STELLAR } from "./config.ts";
import { saveEnv, sleep } from "./env.ts";

export const server = new rpc.Server(STELLAR.rpcUrl);
const horizon = new Horizon.Server(STELLAR.horizonUrl);
export const USDC = new Asset("USDC", STELLAR.usdcIssuer);

export async function stellarAccount(): Promise<Keypair> {
  let secret = process.env.STELLAR_SECRET;
  if (!secret) {
    const kp = Keypair.random();
    await server.fundAddress(kp.publicKey());
    saveEnv("STELLAR_SECRET", kp.secret());
    saveEnv("STELLAR_ADDRESS", kp.publicKey());
    console.log(`created and funded Stellar account ${kp.publicKey()}`);
    secret = kp.secret();
  }
  return Keypair.fromSecret(secret);
}

export async function invoke(
  kp: Keypair,
  contractId: string,
  method: string,
  args: Array<xdr.ScVal>,
) {
  const account = await server.getAccount(kp.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: STELLAR.passphrase,
  })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(120)
    .build();
  const prepared = await server.prepareTransaction(tx);
  prepared.sign(kp);
  return submit(prepared);
}

async function submit(tx: Parameters<typeof server.sendTransaction>[0]) {
  let sent = await server.sendTransaction(tx);
  for (let i = 0; sent.status === "TRY_AGAIN_LATER" && i < 5; i++) {
    await sleep(2000);
    sent = await server.sendTransaction(tx);
  }
  if (sent.status === "ERROR" || sent.status === "TRY_AGAIN_LATER") {
    throw new Error(
      `Stellar rejected ${sent.hash}: ${sent.status} ${sent.errorResult?.toXDR("base64") ?? ""}`,
    );
  }
  const got = await server.pollTransaction(sent.hash, { attempts: 60 });
  if (got.status !== "SUCCESS") {
    throw new Error(`Stellar tx ${sent.hash} ended ${got.status}`);
  }
  return { hash: sent.hash, ledger: got.ledger, returnValue: got.returnValue, events: got.events };
}

async function classic(kp: Keypair, op: xdr.Operation) {
  const account = await horizon.loadAccount(kp.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: STELLAR.passphrase,
  })
    .addOperation(op)
    .setTimeout(120)
    .build();
  tx.sign(kp);
  const res = await horizon.submitTransaction(tx);
  return res.hash;
}

export async function ensureUsdcTrustline(kp: Keypair) {
  const acc = await horizon.loadAccount(kp.publicKey());
  const has = acc.balances.some(
    (b: any) => b.asset_code === "USDC" && b.asset_issuer === STELLAR.usdcIssuer,
  );
  if (has) {
    return null;
  }
  const hash = await classic(kp, Operation.changeTrust({ asset: USDC }));
  console.log(`added USDC trustline: ${hash}`);
  return hash;
}

export async function contractRecipient(kp: Keypair) {
  if (process.env.STELLAR_C_RECIPIENT) {
    return { id: process.env.STELLAR_C_RECIPIENT, deployHash: null };
  }
  const asset = new Asset("RAYSPIKE", kp.publicKey());
  const hash = await deploySac(kp, asset);
  const id = asset.contractId(STELLAR.passphrase);
  saveEnv("STELLAR_C_RECIPIENT", id);
  console.log(`deployed C recipient ${id}: ${hash}`);
  return { id, deployHash: hash };
}

async function deploySac(kp: Keypair, asset: Asset) {
  const account = await server.getAccount(kp.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: BASE_FEE,
    networkPassphrase: STELLAR.passphrase,
  })
    .addOperation(Operation.createStellarAssetContract({ asset }))
    .setTimeout(120)
    .build();
  const prepared = await server.prepareTransaction(tx);
  prepared.sign(kp);
  return (await submit(prepared)).hash;
}

export async function usdcBalance(who: string): Promise<bigint> {
  const anySource = Keypair.random();
  const tx = new TransactionBuilder(new Account(anySource.publicKey(), "0"), {
    fee: BASE_FEE,
    networkPassphrase: STELLAR.passphrase,
  })
    .addOperation(new Contract(STELLAR.usdcSac).call("balance", Address.fromString(who).toScVal()))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) {
    throw new Error(`balance(${who}) failed: ${JSON.stringify(sim)}`);
  }
  return BigInt(scValToNative(sim.result.retval));
}

export const stellarTx = (hash: string) => `${STELLAR.explorer}/tx/${hash}`;
