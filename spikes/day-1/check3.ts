// Day-1 check 3: one Fast Transfer from Base Sepolia to a G… address and one to a C…
// address through Stellar's CctpForwarder, with maxFee from Iris and mint_and_forward
// called on Stellar.
//
//   node --env-file-if-exists=.env check3.ts
import { xdr } from "@stellar/stellar-sdk";
import { type Hex } from "viem";
import { BASE_SEPOLIA, STELLAR } from "./lib/config.ts";
import { contractBytes32, forwarderHookData, parseMessage } from "./lib/codec.ts";
import { erc20, evmTx, evmWallet, pub, tokenMessenger } from "./lib/evm.ts";
import { saveResult } from "./lib/env.ts";
import { fastMaxFee, waitForAttestation } from "./lib/iris.ts";
import {
  contractRecipient,
  ensureUsdcTrustline,
  invoke,
  stellarAccount,
  stellarTx,
  usdcBalance,
} from "./lib/stellar.ts";

const AMOUNT = 1_000_000n; // 1 USDC, Ray's minimum Leg

const kp = await stellarAccount();
const wallet = evmWallet();
const trustlineTx = await ensureUsdcTrustline(kp);
const c = await contractRecipient(kp);
const forwarder = contractBytes32(STELLAR.cctpForwarder);

const recipients = [
  { kind: "G", address: kp.publicKey() },
  { kind: "C", address: c.id },
];

const usdcOnBase = await pub.readContract({
  address: BASE_SEPOLIA.usdc,
  abi: erc20,
  functionName: "balanceOf",
  args: [wallet.account.address],
});
if (usdcOnBase < AMOUNT * BigInt(recipients.length)) {
  throw new Error(`${wallet.account.address} holds ${usdcOnBase} USDC subunits on Base Sepolia; need ${AMOUNT * 2n}. Run ./wizard.sh.`);
}

const transfers = [];
for (const r of recipients) {
  console.log(`\n— Fast Transfer 1 USDC, Base Sepolia → ${r.kind} ${r.address}`);
  const fee = await fastMaxFee(BASE_SEPOLIA.domain, STELLAR.domain, AMOUNT);
  console.log(`  iris fee ${fee.minimumFeeBps} bps → maxFee ${fee.maxFee}`);

  const approveTx = await wallet.writeContract({
    address: BASE_SEPOLIA.usdc,
    abi: erc20,
    functionName: "approve",
    args: [BASE_SEPOLIA.tokenMessenger, AMOUNT],
  });
  await pub.waitForTransactionReceipt({ hash: approveTx });

  const hookData = forwarderHookData(r.address);
  const burnTx = await wallet.writeContract({
    address: BASE_SEPOLIA.tokenMessenger,
    abi: tokenMessenger,
    functionName: "depositForBurnWithHook",
    args: [AMOUNT, STELLAR.domain, forwarder, BASE_SEPOLIA.usdc, forwarder, fee.maxFee, 1000, hookData],
  });
  const burnReceipt = await pub.waitForTransactionReceipt({ hash: burnTx });
  console.log(`  burn ${burnReceipt.status} ${evmTx(burnTx)}`);
  const burnedAt = Date.now();

  const { messages, answers } = await waitForAttestation(BASE_SEPOLIA.domain, burnTx);
  const attestedAfterMs = Date.now() - burnedAt;
  const [m] = messages;
  const header = parseMessage(m.message);
  const body = m.decodedMessage?.decodedMessageBody ?? {};

  const before = await usdcBalance(r.address);
  const minted = await invoke(kp, STELLAR.cctpForwarder, "mint_and_forward", [
    xdr.ScVal.scvBytes(Buffer.from(m.message.slice(2), "hex")),
    xdr.ScVal.scvBytes(Buffer.from(m.attestation.slice(2), "hex")),
  ]);
  const after = await usdcBalance(r.address);
  console.log(`  mint_and_forward ${stellarTx(minted.hash)}`);
  console.log(`  ${r.kind} balance ${before} → ${after} (7-decimal subunits)`);

  transfers.push({
    recipient: r,
    amount: AMOUNT,
    fee: { minimumFeeBps: fee.minimumFeeBps, protocolFee: fee.protocolFee, maxFee: fee.maxFee, tiers: fee.tiers },
    approveTx,
    burnTx,
    iris: {
      status: m.status,
      delayReason: m.delayReason,
      eventNonce: m.eventNonce,
      attestedAfterMs,
      feeExecuted: body.feeExecuted ?? null,
      finalityThresholdExecuted: header.finalityThresholdExecuted,
      answers,
    },
    mintAndForwardTx: minted.hash,
    balanceBefore: before,
    balanceAfter: after,
    received: after - before,
  });
}

saveResult("check3", {
  ranAt: new Date().toISOString(),
  evmSender: wallet.account.address,
  stellarCaller: kp.publicKey(),
  trustlineTx,
  cRecipientDeployTx: c.deployHash,
  transfers,
});
