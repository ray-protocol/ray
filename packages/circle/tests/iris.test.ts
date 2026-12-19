import { describe, expect, it } from "vite-plus/test";
import { createIris } from "../iris.ts";
import type { IrisDeps } from "../iris.ts";
import fixtures from "./fixtures/iris.json" with { type: "json" };

type Answer = { readonly http: number; readonly body: unknown };

const SPIKE_OWNER_KEY = "0x23e0d3e49abc9e50a159789eb253b762df8e9800f0a011f9dd40c2aec2e111c0";
const SPIKE_RECEIVER = "0x0000000000000000000000001bfd4a5235115358bdc78ab9bce1d0357fad6229";
const CCTP_FORWARDER = "0x3de86ac50b47eaf2840fe23e48179551660fd1072fba6f445d4a6bd7af4ab93e";

const replay = (answers: ReadonlyArray<Answer | "network error">) => {
  const urls: Array<string> = [];
  let clock = 0;
  const deps: IrisDeps = {
    fetch: (url) => {
      const answer = answers[Math.min(urls.length, answers.length - 1)];
      urls.push(url);
      return answer === undefined || answer === "network error"
        ? Promise.reject(new TypeError("fetch failed"))
        : Promise.resolve(new Response(JSON.stringify(answer.body), { status: answer.http }));
    },
    sleep: (ms) => {
      clock += ms;
      return Promise.resolve();
    },
    now: () => clock,
  };
  return { deps, urls };
};

const twoMessages = (body: unknown) => {
  const messages =
    typeof body === "object" && body !== null && "messages" in body && Array.isArray(body.messages)
      ? body.messages
      : [];
  return { messages: [...messages, ...messages] };
};

describe("waitForAttestation", () => {
  it("waits through a 404 and pending_confirmations, then returns the message Circle attested from Stellar", async () => {
    const { deps, urls } = replay(fixtures.stellarMessage.answers);

    const result = await createIris(deps).waitForAttestation({
      sourceDomain: 27,
      txHash: fixtures.stellarMessage.txHash,
    });

    expect(urls).toEqual(
      Array.from(
        { length: 3 },
        () =>
          "https://iris-api-sandbox.circle.com/v2/messages/27?transactionHash=4a93d55bd8cd9ffbd9cb61feda93af8d6e6555d35e49a6c3f2a77e67cfb2426a",
      ),
    );
    expect(result.isOk() && result.value).toMatchObject([
      {
        header: {
          sourceDomain: 27,
          destinationDomain: 6,
          nonce: "0x6eda3db1902cfe9dd57959e39a351f78c91aec2b9d96df199076eee71d840871",
          sender: SPIKE_OWNER_KEY,
          recipient: SPIKE_RECEIVER,
          minFinalityThreshold: 2000,
          finalityThresholdExecuted: 2000,
        },
      },
    ]);
    const [attested] = result.isOk() ? result.value : [];
    expect(attested?.attestation).toMatch(/^0x09af447f/);
    expect(attested?.header.body).toMatch(new RegExp(`^0x01${SPIKE_OWNER_KEY.slice(2)}00000000`));
  });

  it("asks for a Stellar transaction by its lowercase hash without 0x", async () => {
    const { deps, urls } = replay(fixtures.stellarMessage.answers);

    await createIris(deps).waitForAttestation({
      sourceDomain: 27,
      txHash: `0x${fixtures.stellarMessage.txHash.toUpperCase()}`,
    });

    expect(urls[0]).toMatch(/transactionHash=4a93d55b[0-9a-f]{56}$/);
  });

  it("asks for an EVM burn by its 0x hash and returns the burn to Stellar's forwarder", async () => {
    const { deps, urls } = replay(fixtures.baseBurn.answers);

    const result = await createIris(deps).waitForAttestation({
      sourceDomain: 6,
      txHash: fixtures.baseBurn.txHash,
    });

    expect(urls[0]).toBe(
      `https://iris-api-sandbox.circle.com/v2/messages/6?transactionHash=${fixtures.baseBurn.txHash}`,
    );
    expect(result.isOk() && result.value).toMatchObject([
      {
        header: {
          sourceDomain: 6,
          destinationDomain: 27,
          destinationCaller: CCTP_FORWARDER,
          minFinalityThreshold: 1000,
          finalityThresholdExecuted: 1000,
        },
      },
    ]);
  });

  it("keeps waiting while Iris lists fewer messages than the Withdrawal has Legs", async () => {
    const complete = fixtures.stellarMessage.answers[2];
    const { deps, urls } = replay([
      complete ?? { http: 404, body: {} },
      { http: 200, body: twoMessages(complete?.body) },
    ]);

    const result = await createIris(deps).waitForAttestation({
      sourceDomain: 27,
      txHash: fixtures.stellarMessage.txHash,
      count: 2,
    });

    expect(urls).toHaveLength(2);
    expect(result.isOk() && result.value).toHaveLength(2);
  });

  it("retries after a network failure", async () => {
    const { deps, urls } = replay(["network error", ...fixtures.stellarMessage.answers.slice(2)]);

    const result = await createIris(deps).waitForAttestation({
      sourceDomain: 27,
      txHash: fixtures.stellarMessage.txHash,
    });

    expect(urls).toHaveLength(2);
    expect(result.isOk()).toBe(true);
  });

  it("gives up once the time limit passes", async () => {
    const { deps, urls } = replay([{ http: 404, body: { error: "Message not found" } }]);

    const result = await createIris(deps).waitForAttestation({
      sourceDomain: 27,
      txHash: fixtures.stellarMessage.txHash,
      timeoutMs: 60_000,
      everyMs: 5000,
    });

    expect(result.isErr() && result.error).toMatchObject({
      _tag: "IrisTimeoutError",
      sourceDomain: 27,
      txHash: fixtures.stellarMessage.txHash,
    });
    expect(urls).toHaveLength(13);
  });
});

const BASE_SEPOLIA_TO_STELLAR = [
  { finalityThreshold: 1000, minimumFee: 1.3 },
  { finalityThreshold: 2000, minimumFee: 0 },
];

const answering = (body: unknown): IrisDeps => ({
  fetch: () => Promise.resolve(Response.json(body)),
  sleep: () => Promise.resolve(),
  now: () => 0,
});

describe("fastTransferFeeBps", () => {
  it("reads the Fast Transfer tier from Iris", async () => {
    const result = await createIris(answering(BASE_SEPOLIA_TO_STELLAR)).fastTransferFeeBps(6, 27);

    expect(result.isOk() && result.value).toBe(1.3);
  });

  it("fails when Iris lists no Fast Transfer tier", async () => {
    const result = await createIris(answering([BASE_SEPOLIA_TO_STELLAR[1]])).fastTransferFeeBps(
      6,
      27,
    );

    expect(result.isErr() && result.error).toMatchObject({
      _tag: "NoFastTransferTierError",
      sourceDomain: 6,
      destinationDomain: 27,
    });
  });
});

describe("waitForAttestation with a shorter default wait", () => {
  it("gives up after the wait the adapter was made with, so a caller can retry later", async () => {
    const { deps } = replay([{ http: 404, body: { code: "not_found" } }]);

    const result = await createIris({ ...deps, timeoutMs: 20_000 }).waitForAttestation({
      sourceDomain: 27,
      txHash: fixtures.stellarMessage.txHash,
    });

    expect(result.isErr() && result.error._tag).toBe("IrisTimeoutError");
    expect(
      result.isErr() && result.error._tag === "IrisTimeoutError" && result.error.timeoutMs,
    ).toBe(20_000);
  });
});
