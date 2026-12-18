// Dry run of check 1's delivery, with no gas and nothing deployed: simulates receiveMessage
// on the live Base Sepolia MessageTransmitterV2 for each attested message, with SpikeReceiver's
// runtime code placed at the receiver address by a state override.
//
//   node --env-file-if-exists=.env simulate1.ts
import { decodeEventLog, encodeFunctionData, type Hex } from "viem";
import { BASE_SEPOLIA } from "./lib/config.ts";
import { compile, messageTransmitter, publicClient } from "./lib/evm.ts";
import { loadResult, saveResult } from "./lib/env.ts";

const HANDLERS = ["None", "Finalized", "Unfinalized"];
const attested = loadResult<{ receiver: Hex; body: Hex; runs: { stellarTx: string; message: Hex; attestation: Hex }[] }>(
  "check1-attested",
);
if (!attested) throw new Error("No results/check1-attested.json; run check1 first");

const receiver = compile("SpikeReceiver.sol", "SpikeReceiver");
const sim = await publicClient.simulateCalls({
  account: "0x000000000000000000000000000000000000dEaD",
  stateOverrides: [{ address: attested.receiver, code: receiver.runtime }],
  calls: attested.runs.map((r) => ({
    to: BASE_SEPOLIA.messageTransmitter,
    data: encodeFunctionData({ abi: messageTransmitter, functionName: "receiveMessage", args: [r.message, r.attestation] }),
  })),
});

const runs = sim.results.map((res, i) => ({
  stellarTx: attested.runs[i].stellarTx,
  status: res.status,
  error: res.error?.message.split("\n")[0] ?? null,
  receiverLogs: (res.logs ?? [])
    .filter((l) => l.address.toLowerCase() === attested.receiver.toLowerCase())
    .map((l) => decodeEventLog({ abi: receiver.abi, data: l.data, topics: l.topics }) as any)
    .map((e) => ({
      handler: HANDLERS[Number(e.args.handler)],
      sourceDomain: e.args.sourceDomain,
      sender: e.args.sender,
      finalityThresholdExecuted: e.args.finalityThresholdExecuted,
      bodyMatches: e.args.messageBody === attested.body,
    })),
}));
console.dir(runs, { depth: 5 });
saveResult("simulate1", { ranAt: new Date().toISOString(), block: await publicClient.getBlockNumber(), receiver: attested.receiver, runs });
