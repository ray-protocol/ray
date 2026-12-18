import { xdr } from "@stellar/stellar-sdk";
import type { Hex } from "viem";
import { BASE_SEPOLIA, STELLAR } from "./lib/config.ts";
import { contractBytes32, forwarderHookData, parseMessage } from "./lib/codec.ts";
import { erc20, evmTx, evmWallet, publicClient, tokenMessenger } from "./lib/evm.ts";
import { loadResult, saveResult } from "./lib/env.ts";
import { fastMaxFee, waitForAttestation } from "./lib/iris.ts";
import {
  contractRecipient,
  ensureUsdcTrustline,
  invoke,
  stellarAccount,
  stellarTx,
  usdcBalance,
} from "./lib/stellar.ts";

const ONE_USDC = 1_000_000n;
const FAST_TRANSFER = 1000;
const STELLAR_SUBUNITS_PER_CCTP_SUBUNIT = 10n;

const kp = await stellarAccount();
const wallet = evmWallet();
const trustlineTx = await ensureUsdcTrustline(kp);
const cRecipient = await contractRecipient(kp);
const forwarder = contractBytes32(STELLAR.cctpForwarder);

const recipients = [
  { kind: "G", address: kp.publicKey() },
  { kind: "C", address: cRecipient.id },
];

type Transfer = {
  recipient: { kind: string; address: string };
  amount: bigint;
  fee: Record<string, unknown>;
  approveTx: Hex;
  burnTx: Hex;
  iris?: Record<string, unknown>;
  mintAndForwardTx?: string;
  balanceBefore?: bigint;
  balanceAfter?: bigint;
  received?: bigint;
  expected?: bigint;
  pass?: boolean;
};
const previous = loadResult<{ transfers: Array<Transfer> }>("check3");
const transfers: Array<Transfer> = (previous?.transfers ?? []).map((t) => ({
  ...t,
  amount: BigInt(t.amount),
}));
const save = () =>
  saveResult("check3", {
    ranAt: new Date().toISOString(),
    evmSender: wallet.account.address,
    stellarCaller: kp.publicKey(),
    trustlineTx: trustlineTx ?? (previous as any)?.trustlineTx ?? null,
    cRecipientDeployTx: cRecipient.deployHash ?? (previous as any)?.cRecipientDeployTx ?? null,
    transfers,
  });

const toBurn = recipients.filter((r) => !transfers.some((t) => t.recipient.address === r.address));
const usdcOnBase = await publicClient.readContract({
  address: BASE_SEPOLIA.usdc,
  abi: erc20,
  functionName: "balanceOf",
  args: [wallet.account.address],
});
if (usdcOnBase < ONE_USDC * BigInt(toBurn.length)) {
  throw new Error(
    `${wallet.account.address} holds ${usdcOnBase} USDC subunits on Base Sepolia; needs ${ONE_USDC * BigInt(toBurn.length)}. Fund it (see README).`,
  );
}

for (const r of recipients) {
  let t = transfers.find((x) => x.recipient.address === r.address);
  if (t?.mintAndForwardTx) {
    console.log(`\n— ${r.kind} ${r.address} already done`);
    continue;
  }

  if (!t) {
    console.log(`\n— Fast Transfer 1 USDC, Base Sepolia → ${r.kind} ${r.address}`);
    const fee = await fastMaxFee(BASE_SEPOLIA.domain, STELLAR.domain, ONE_USDC);
    console.log(`  iris fee ${fee.minimumFeeBps} bps → maxFee ${fee.maxFee}`);

    const approveTx = await wallet.writeContract({
      address: BASE_SEPOLIA.usdc,
      abi: erc20,
      functionName: "approve",
      args: [BASE_SEPOLIA.tokenMessenger, ONE_USDC],
    });
    await publicClient.waitForTransactionReceipt({ hash: approveTx });

    const burnTx = await wallet.writeContract({
      address: BASE_SEPOLIA.tokenMessenger,
      abi: tokenMessenger,
      functionName: "depositForBurnWithHook",
      args: [
        ONE_USDC,
        STELLAR.domain,
        forwarder,
        BASE_SEPOLIA.usdc,
        forwarder,
        fee.maxFee,
        FAST_TRANSFER,
        forwarderHookData(r.address),
      ],
    });
    const burnReceipt = await publicClient.waitForTransactionReceipt({ hash: burnTx });
    console.log(`  burn ${burnReceipt.status} ${evmTx(burnTx)}`);
    if (burnReceipt.status !== "success") {
      throw new Error(`burn ${burnTx} reverted`);
    }
    t = { recipient: r, amount: ONE_USDC, fee, approveTx, burnTx };
    transfers.push(t);
    save();
  } else {
    console.log(`\n— resuming ${r.kind} ${r.address} from burn ${t.burnTx}`);
  }

  const burnBlock = await publicClient.getTransactionReceipt({ hash: t.burnTx });
  const burnedAt =
    Number((await publicClient.getBlock({ blockNumber: burnBlock.blockNumber })).timestamp) * 1000;
  const { messages, answers } = await waitForAttestation(BASE_SEPOLIA.domain, t.burnTx);
  const [m] = messages;
  const header = parseMessage(m.message);
  const decoded = m.decodedMessage?.decodedMessageBody ?? {};
  const feeExecuted = (decoded.feeExecuted ?? null) !== null ? BigInt(decoded.feeExecuted) : null;
  t.iris = {
    status: m.status,
    delayReason: m.delayReason,
    eventNonce: m.eventNonce,
    attestedAfterBurnBlockMs: Date.now() - burnedAt,
    feeExecuted,
    finalityThresholdExecuted: header.finalityThresholdExecuted,
    answers,
  };
  save();

  const before = await usdcBalance(r.address);
  const minted = await invoke(kp, STELLAR.cctpForwarder, "mint_and_forward", [
    xdr.ScVal.scvBytes(Buffer.from(m.message.slice(2), "hex")),
    xdr.ScVal.scvBytes(Buffer.from(m.attestation.slice(2), "hex")),
  ]);
  const after = await usdcBalance(r.address);
  console.log(`  mint_and_forward ${stellarTx(minted.hash)}`);

  t.expected =
    feeExecuted === null ? undefined : (t.amount - feeExecuted) * STELLAR_SUBUNITS_PER_CCTP_SUBUNIT;
  Object.assign(t, {
    mintAndForwardTx: minted.hash,
    balanceBefore: before,
    balanceAfter: after,
    received: after - before,
  });
  t.pass =
    t.received! > 0n &&
    t.received === t.expected &&
    header.finalityThresholdExecuted === FAST_TRANSFER &&
    (m.delayReason ?? null) === null;
  console.log(
    `  ${r.kind} balance ${before} → ${after}, expected +${t.expected}: ${t.pass ? "PASS" : "FAIL"}`,
  );
  save();
}
