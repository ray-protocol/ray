// Day-1 checks 1 and 2: a Stellar G account sends a CCTP message with no USDC to a
// receiver on Base Sepolia. Iris attests it, receiveMessage delivers it, and the
// receiver logs sourceDomain, sender, finalityThresholdExecuted, the body and the handler.
//
//   node --env-file-if-exists=.env check1.ts
//
// It runs in two halves, so the Stellar side can be proved before the EVM key has gas:
//   A. send_message on Stellar and wait for Iris. Saved to results/check1-attested.json.
//   B. deploy the receiver (if needed) and deliver each attested message on Base Sepolia.
// The receiver's address is predicted as the EVM key's first CREATE, so A can target it early.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Address, StrKey, nativeToScVal, xdr } from "@stellar/stellar-sdk";
import { decodeEventLog, getContractAddress, type Hex } from "viem";
import { BASE_SEPOLIA, STELLAR } from "./lib/config.ts";
import { evmBytes32, parseMessage, rayBody } from "./lib/codec.ts";
import { compile, evmTx, evmWallet, messageTransmitter, pub } from "./lib/evm.ts";
import { ROOT, saveEnv, saveResult } from "./lib/env.ts";
import { waitForAttestation } from "./lib/iris.ts";
import { invoke, stellarAccount, stellarTx } from "./lib/stellar.ts";

const HANDLERS = ["None", "Finalized", "Unfinalized"];
const ATTESTED = join(ROOT, "results", "check1-attested.json");

const kp = await stellarAccount();
const wallet = evmWallet();
const deployer = wallet.account.address;
const receiver = compile("SpikeReceiver.sol", "SpikeReceiver");

let receiverAddress = process.env.RECEIVER_ADDRESS as Hex | undefined;
if (!receiverAddress) {
  const nonce = await pub.getTransactionCount({ address: deployer });
  if (nonce !== 0) throw new Error(`${deployer} has nonce ${nonce}; set RECEIVER_ADDRESS or use a fresh key`);
  receiverAddress = getContractAddress({ from: deployer, nonce: 0n });
  console.log(`receiver will be deployed at ${receiverAddress} (first CREATE of ${deployer})`);
}

// The body is a real Withdrawal body from the spec, so its size and layout travel too.
const body = rayBody({ owner: kp.publicKey(), index: 0, amount: 1_000_000n, maxFee: 156n, recipient: kp.publicKey() });
const ownerBytes32 = `0x${Buffer.from(StrKey.decodeEd25519PublicKey(kp.publicKey())).toString("hex")}`;

// ── A. Stellar → Iris ─────────────────────────────────────────────────────
type Attested = {
  minFinalityThreshold: number;
  stellarTx: string;
  stellarLedger: number;
  sentAt: string;
  attestedAfterMs: number;
  iris: { status: string; eventNonce: string; delayReason: string | null; answers: unknown[] };
  message: Hex;
  attestation: Hex;
  header: ReturnType<typeof parseMessage>;
};
let attested: { receiver: Hex; body: Hex; runs: Attested[] };

if (existsSync(ATTESTED)) {
  attested = JSON.parse(readFileSync(ATTESTED, "utf8"));
  if (attested.receiver.toLowerCase() !== receiverAddress.toLowerCase()) {
    throw new Error(`${ATTESTED} targets ${attested.receiver}, not ${receiverAddress}; delete it to start over`);
  }
  console.log(`reusing ${attested.runs.length} attested messages from results/check1-attested.json`);
} else {
  const runs: Attested[] = [];
  for (const minFinalityThreshold of [2000, 1000]) {
    console.log(`\n— send_message, min_finality_threshold ${minFinalityThreshold}, no USDC`);
    const sent = await invoke(kp, STELLAR.messageTransmitter, "send_message", [
      Address.fromString(kp.publicKey()).toScVal(),
      nativeToScVal(BASE_SEPOLIA.domain, { type: "u32" }),
      xdr.ScVal.scvBytes(evmBytes32(receiverAddress)),
      xdr.ScVal.scvBytes(Buffer.alloc(32)), // destination_caller 0: anyone can deliver
      nativeToScVal(minFinalityThreshold, { type: "u32" }),
      xdr.ScVal.scvBytes(body),
    ]);
    const sentAt = new Date();
    console.log(`  stellar tx ${stellarTx(sent.hash)}`);
    const { messages, answers } = await waitForAttestation(STELLAR.domain, sent.hash);
    const [m] = messages;
    runs.push({
      minFinalityThreshold,
      stellarTx: sent.hash,
      stellarLedger: sent.ledger,
      sentAt: sentAt.toISOString(),
      attestedAfterMs: Date.now() - sentAt.getTime(),
      iris: { status: m.status, eventNonce: m.eventNonce, delayReason: m.delayReason, answers },
      message: m.message as Hex,
      attestation: m.attestation as Hex,
      header: parseMessage(m.message),
    });
    console.log(`  attested: finalityThresholdExecuted ${runs.at(-1)!.header.finalityThresholdExecuted}`);
  }
  attested = { receiver: receiverAddress, body: `0x${body.toString("hex")}`, runs };
  saveResult("check1-attested", attested);
}

// ── B. Deliver on Base Sepolia ────────────────────────────────────────────
const gas = await pub.getBalance({ address: deployer });
if (gas === 0n) {
  console.log(`\n${deployer} has no Base Sepolia ETH. Run ./wizard.sh, then run this again to deliver.`);
  process.exit(0);
}

let receiverDeployTx: Hex | null = null;
if (!process.env.RECEIVER_ADDRESS) {
  receiverDeployTx = await wallet.deployContract({ abi: receiver.abi, bytecode: receiver.bytecode });
  const r = await pub.waitForTransactionReceipt({ hash: receiverDeployTx });
  if (r.contractAddress?.toLowerCase() !== receiverAddress.toLowerCase()) {
    throw new Error(`receiver deployed at ${r.contractAddress}, expected ${receiverAddress}`);
  }
  saveEnv("RECEIVER_ADDRESS", receiverAddress);
  console.log(`deployed SpikeReceiver ${receiverAddress}: ${evmTx(receiverDeployTx)}`);
}

const delivered = [];
for (const run of attested.runs) {
  console.log(`\n— receiveMessage for ${run.stellarTx}`);
  const args = [run.message, run.attestation] as const;
  const deliverTx = await wallet.writeContract({
    address: BASE_SEPOLIA.messageTransmitter,
    abi: messageTransmitter,
    functionName: "receiveMessage",
    args,
  });
  const receipt = await pub.waitForTransactionReceipt({ hash: deliverTx });
  console.log(`  ${receipt.status} ${evmTx(deliverTx)}`);

  const logs = receipt.logs
    .filter((l) => l.address.toLowerCase() === receiverAddress!.toLowerCase())
    .map((l) => decodeEventLog({ abi: receiver.abi, data: l.data, topics: l.topics }) as any)
    .map((e) => ({
      handler: HANDLERS[Number(e.args.handler)],
      sourceDomain: e.args.sourceDomain,
      sender: e.args.sender,
      senderIsOwnerKey: e.args.sender === ownerBytes32,
      finalityThresholdExecuted: e.args.finalityThresholdExecuted,
      messageBody: e.args.messageBody,
      bodyMatches: e.args.messageBody === attested.body,
    }));
  console.log("  receiver logged", logs);

  // Delivering the same message again must fail: Circle used up its nonce.
  let replay: string;
  try {
    await pub.simulateContract({ account: wallet.account, address: BASE_SEPOLIA.messageTransmitter, abi: messageTransmitter, functionName: "receiveMessage", args });
    replay = "ACCEPTED (unexpected)";
  } catch (e: any) {
    replay = `reverted: ${(e.shortMessage ?? e.message).split("\n")[0]}`;
  }
  console.log(`  replay ${replay}`);

  delivered.push({
    stellarTx: run.stellarTx,
    minFinalityThreshold: run.minFinalityThreshold,
    finalityThresholdExecuted: run.header.finalityThresholdExecuted,
    deliverTx,
    deliverStatus: receipt.status,
    deliverGasUsed: receipt.gasUsed,
    receiverLogs: logs,
    replay,
  });
}

saveResult("check1", {
  ranAt: new Date().toISOString(),
  stellarSender: kp.publicKey(),
  receiver: receiverAddress,
  receiverDeployTx,
  evmDeliverer: deployer,
  bodyBytes: body.length,
  attested: attested.runs.map(({ message, attestation, ...r }) => r),
  delivered,
});
