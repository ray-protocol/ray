import { IRIS, STELLAR } from "./config.ts";
import { sleep } from "./env.ts";

export type IrisAnswer = { at: string; http: number; body: unknown };

export type IrisMessage = {
  status: string;
  message: string;
  attestation: string;
  eventNonce: string;
  cctpVersion: number;
  delayReason: string | null;
  decodedMessage: Record<string, any> | null;
};

export function irisHash(sourceDomain: number, hash: string) {
  const h = hash.toLowerCase();
  return sourceDomain === STELLAR.domain ? h.replace(/^0x/, "") : h.startsWith("0x") ? h : `0x${h}`;
}

export async function waitForAttestation(
  sourceDomain: number,
  txHash: string,
  { timeoutMs = 30 * 60_000, everyMs = 5000 } = {},
): Promise<{ messages: Array<IrisMessage>; answers: Array<IrisAnswer> }> {
  const url = `${IRIS}/v2/messages/${sourceDomain}?transactionHash=${irisHash(sourceDomain, txHash)}`;
  const answers: Array<IrisAnswer> = [];
  const deadline = Date.now() + timeoutMs;
  let last = "";
  while (Date.now() < deadline) {
    let res: Response;
    try {
      res = await fetch(url);
    } catch (error: any) {
      console.log(`  iris ${sourceDomain}: network error, retrying (${error.message})`);
      await sleep(everyMs);
      continue;
    }
    const body: any = await res.json().catch(() => null);
    const summary = `${res.status} ${JSON.stringify(body?.messages?.map((m: IrisMessage) => [m.status, m.delayReason]) ?? body)}`;
    if (summary !== last) {
      answers.push({ at: new Date().toISOString(), http: res.status, body });
      console.log(`  iris ${sourceDomain}: ${summary}`);
      last = summary;
    }
    const msgs: Array<IrisMessage> | undefined = body?.messages;
    if (
      res.ok &&
      msgs?.length &&
      msgs.every((m) => m.status === "complete" && m.attestation?.startsWith("0x"))
    ) {
      return { messages: msgs, answers };
    }
    await sleep(res.status === 429 ? 30_000 : everyMs);
  }
  throw Object.assign(new Error(`Iris did not attest ${txHash} within ${timeoutMs / 1000}s`), {
    answers,
  });
}

export async function fastMaxFee(src: number, dst: number, amount: bigint) {
  const res = await fetch(`${IRIS}/v2/burn/USDC/fees/${src}/${dst}`);
  if (!res.ok) {
    throw new Error(`Iris fees ${src}→${dst}: HTTP ${res.status} ${await res.text()}`);
  }
  const tiers: Array<{ finalityThreshold: number; minimumFee: number }> = await res.json();
  const fast = tiers.find((t) => t.finalityThreshold === 1000);
  if (!fast) {
    throw new Error(`No Fast tier in ${JSON.stringify(tiers)}`);
  }
  return { tiers, minimumFeeBps: fast.minimumFee, ...maxFeeFor(amount, fast.minimumFee) };
}

export function maxFeeFor(amount: bigint, bps: number) {
  const protocolFee = (amount * BigInt(Math.round(bps * 100))) / 1_000_000n;
  return { protocolFee, maxFee: (protocolFee * 120n) / 100n };
}
