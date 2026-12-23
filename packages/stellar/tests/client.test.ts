import { parseCctpMessage } from "@rayprotocol/core/cctp";
import { STELLAR_TESTNET } from "@rayprotocol/core/chains";
import { Keypair } from "@stellar/stellar-sdk";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createStellarClient } from "../client.ts";
import minting from "./fixtures/mint-and-forward.json" with { type: "json" };
import recorded from "./fixtures/stellar-leg-transactions.json" with { type: "json" };

const OWNER = "GCKMTHJQTXYBOFF36LW7QZCFFQFSQLSWQZA4B4IE2CVDICNJYV2KTUDT";
const SENT = "9fe1325541fdaed13c5bc1a4e2710d6b3975d60d2dc4dc88503fca4bce0c851d";
const ABOVE_BALANCE = "9e426141696728e16312cc45d14865d67f6deb14e8dd398f4f7a946ad6252fe9";

const answerFor = (hash: string) =>
  hash === SENT
    ? recorded.answers.sent
    : hash === ABOVE_BALANCE
      ? recorded.answers.aboveBalance
      : undefined;

const requestedHash = (sent: unknown): string => {
  const body: unknown = JSON.parse(typeof sent === "string" ? sent : "{}");
  const params =
    typeof body === "object" && body !== null && "params" in body ? body.params : undefined;
  return typeof params === "object" && params !== null && "hash" in params
    ? String(params.hash)
    : "";
};

const recordedRpc = () =>
  vi
    .spyOn(globalThis, "fetch")
    .mockImplementation((_input, init) =>
      Promise.resolve(Response.json(answerFor(requestedHash(init?.body)) ?? {})),
    );

const client = () =>
  createStellarClient({
    feeSourceSecret: Keypair.fromRawEd25519Seed(Buffer.alloc(32, 8)).secret(),
    rpcUrl: "https://soroban-testnet.example",
    sleep: () => Promise.resolve(),
  }).unwrap();

afterEach(() => {
  vi.restoreAllMocks();
});

describe("findTransaction", () => {
  it("gives RayController's stellar_leg_sent event of a Withdrawal whose Stellar Leg landed", async () => {
    recordedRpc();

    const found = await client().findTransaction(SENT);

    const events = found.isOk() ? found.value?.events : undefined;
    expect(found.isOk() && found.value?.ledger).toBe(6_382_008);
    expect(events?.find(({ contract }) => contract === STELLAR_TESTNET.rayController)).toEqual({
      contract: STELLAR_TESTNET.rayController,
      topics: ["stellar_leg_sent", OWNER, 0],
      data: { amount: 20_000_000n, recipient: OWNER },
    });
  });

  it("gives RayController's stellar_leg_failed event of a Stellar Leg above the balance", async () => {
    recordedRpc();

    const found = await client().findTransaction(ABOVE_BALANCE);

    const events = found.isOk() ? found.value?.events : undefined;
    expect(events).toEqual([
      {
        contract: STELLAR_TESTNET.rayController,
        topics: ["stellar_leg_failed", OWNER, 0],
        data: { amount: 20_000_000n, balance: 0n, reason: ["AboveBalance"], recipient: OWNER },
      },
    ]);
  });
});

const isHex = (value: string): value is `0x${string}` => value.startsWith("0x");

const usedBurn = () => {
  const { message, attestation } = minting.burn;
  return isHex(message) && isHex(attestation)
    ? { message, attestation, header: parseCctpMessage(message).unwrap() }
    : undefined;
};

const replayed = (answers: ReadonlyArray<{ readonly answer: unknown }>) => {
  const queue = [...answers];
  return vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(() => Promise.resolve(Response.json(queue.shift()?.answer ?? {})));
};

const withSimulationError = (error: string) =>
  minting.answers.mintAndForward.map((call) =>
    call.method === "simulateTransaction"
      ? { ...call, answer: { ...call.answer, result: { ...call.answer.result, error } } }
      : call,
  );

describe("mintAndForward", () => {
  it("reports a message whose nonce MessageTransmitter already used, from Error(Contract, #6908)", async () => {
    replayed(minting.answers.mintAndForward);
    const burn = usedBurn();

    const minted = burn === undefined ? undefined : await client().mintAndForward(burn);

    expect(minted?.isErr() && minted.error).toMatchObject({
      _tag: "NonceAlreadyUsedError",
      nonce: "0x3e428daf9c482770253436a5c8e736c6ef5eeb6f0856058a99765bda787f342d",
    });
  });

  it("keeps another host error a Stellar RPC error", async () => {
    replayed(withSimulationError("HostError: Error(Contract, #6907)"));
    const burn = usedBurn();

    const minted = burn === undefined ? undefined : await client().mintAndForward(burn);

    expect(minted?.isErr() && minted.error._tag).toBe("StellarRpcError");
  });
});

describe("findMint", () => {
  it("finds the mint_and_forward that received the message, a page of ledgers later", async () => {
    replayed(minting.answers.findMint);
    const burn = usedBurn();

    const found = burn === undefined ? undefined : await client().findMint(burn, 6_380_000);

    expect(found?.isOk() && found.value).toEqual({
      hash: "ff9df881a47489355e32a5418b08829d35f44e1c0bbe5e2368f4de7717bf323e",
      ledger: 6_398_390,
    });
  });

  it("finds nothing for a nonce no message_received event holds, once it reaches the last ledger", async () => {
    const fetched = replayed(minting.answers.findNoMint);
    const burn = usedBurn();
    const unused =
      burn === undefined
        ? undefined
        : { ...burn, header: { ...burn.header, nonce: `0x${"ab".repeat(32)}` as const } };

    const found = unused === undefined ? undefined : await client().findMint(unused, 6_385_000);

    expect(found?.isOk() && found.value).toBeUndefined();
    expect(fetched).toHaveBeenCalledTimes(minting.answers.findNoMint.length);
  });
});
