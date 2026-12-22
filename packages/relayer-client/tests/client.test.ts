import { describe, expect, it } from "vite-plus/test";
import type { QuoteView, WithdrawalView } from "@rayprotocol/core/relayer";
import { createRelayerClient } from "../client.ts";

type Call = { readonly url: string; readonly method: string; readonly body: unknown };

const OWNER = "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP";

const QUOTE: QuoteView = {
  owner: OWNER,
  index: 1,
  walletId: "ray_x",
  receivingAddress: "0x0000000000000000000000000000000000000001",
  stellarReceivingAddress: "CCUGMDWP72NNV4YQFLVBBJ66EFWJCTILGD2R3GHK6QL3D6MEFHQCID6W",
  recipient: OWNER,
  transaction: "AAAA",
  expiresAt: 1_800_000_300_000,
  legs: [],
  stellarLeg: undefined,
  warnings: [],
};

const WITHDRAWAL: WithdrawalView = {
  id: "abc",
  owner: OWNER,
  index: 1,
  walletId: "ray_x",
  receivingAddress: "0x0000000000000000000000000000000000000001",
  stellarReceivingAddress: "CCUGMDWP72NNV4YQFLVBBJ66EFWJCTILGD2R3GHK6QL3D6MEFHQCID6W",
  recipient: OWNER,
  createdAt: 1_800_000_000_000,
  status: "In progress",
  withdraw: { hash: "abc", url: "https://stellar.expert/explorer/testnet/tx/abc" },
  legs: [],
  stellarLeg: undefined,
  note: undefined,
};

const relayer = (answer: (() => Response) | "network error") => {
  const calls: Array<Call> = [];
  const client = createRelayerClient({
    baseUrl: "https://relayer.test/",
    fetch: async (url, init) => {
      calls.push({
        url,
        method: init?.method ?? "GET",
        body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
      });
      return answer === "network error"
        ? Promise.reject(new TypeError("fetch failed"))
        : Promise.resolve(answer());
    },
  });
  return { client, calls };
};

describe("quote", () => {
  it("sends the Owner, the Unified Wallet, the recipient and each Leg's exact amount as text", async () => {
    const { client, calls } = relayer(() => Response.json(QUOTE));

    const quoted = await client.quote({
      owner: OWNER,
      index: 1,
      recipient: OWNER,
      legs: [
        { chain: "base-sepolia", amount: 25_000_000n },
        { chain: "arc-testnet", amount: undefined },
      ],
    });

    expect(calls).toEqual([
      {
        url: "https://relayer.test/quotes",
        method: "POST",
        body: {
          owner: OWNER,
          index: 1,
          recipient: OWNER,
          legs: [{ chain: "base-sepolia", amount: "25000000" }, { chain: "arc-testnet" }],
        },
      },
    ]);
    expect(quoted.isOk() && quoted.value).toEqual(QUOTE);
  });

  it("reads the Relayer's code and message from a refusal", async () => {
    const { client } = relayer(() =>
      Response.json(
        { error: { code: "DailyLimitError", message: "Already made 10 Withdrawals." } },
        { status: 429 },
      ),
    );

    const quoted = await client.quote({ owner: OWNER, index: 0, recipient: OWNER, legs: [] });

    expect(quoted.isErr() && quoted.error).toMatchObject({
      _tag: "RelayerRefusedError",
      code: "DailyLimitError",
      status: 429,
      message: "Already made 10 Withdrawals.",
    });
  });

  it("says Ray didn't answer when the network fails", async () => {
    const { client } = relayer("network error");

    const quoted = await client.quote({ owner: OWNER, index: 0, recipient: OWNER, legs: [] });

    expect(quoted.isErr() && quoted.error._tag).toBe("RelayerUnreachableError");
    expect(quoted.isErr() && quoted.error.message).toContain("Check your connection");
  });

  it("says Ray gave an answer it can't read when the body isn't what a quote is", async () => {
    const { client } = relayer(() => new Response("<html>Bad gateway</html>", { status: 502 }));

    const quoted = await client.quote({ owner: OWNER, index: 0, recipient: OWNER, legs: [] });

    expect(quoted.isErr() && quoted.error._tag).toBe("RelayerAnswerError");
  });
});

describe("submit, status and history", () => {
  it("sends the signed transaction", async () => {
    const { client, calls } = relayer(() => Response.json(WITHDRAWAL, { status: 202 }));

    const submitted = await client.submit("SIGNED");

    expect(calls).toEqual([
      { url: "https://relayer.test/withdrawals", method: "POST", body: { transaction: "SIGNED" } },
    ]);
    expect(submitted.isOk() && submitted.value).toMatchObject({ id: "abc" });
  });

  it("asks for one Withdrawal by its id", async () => {
    const { client, calls } = relayer(() => Response.json({ ...WITHDRAWAL, id: "a/b" }));

    await client.status("a/b");

    expect(calls[0]?.url).toBe("https://relayer.test/withdrawals/a%2Fb");
  });

  it("asks for a Unified Wallet's Withdrawals", async () => {
    const { client, calls } = relayer(() => Response.json([]));

    const listed = await client.history(OWNER, 2);

    expect(calls[0]?.url).toBe(`https://relayer.test/owners/${OWNER}/wallets/2/withdrawals`);
    expect(listed.isOk() && listed.value).toEqual([]);
  });
});
