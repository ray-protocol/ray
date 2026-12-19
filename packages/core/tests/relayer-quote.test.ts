import { describe, expect, it } from "vite-plus/test";
import { STELLAR_TESTNET } from "../chains.ts";
import { OTHER_G, OWNER, START, quoteRequest, relayerWorld } from "./relayer-world.ts";

describe("a quote", () => {
  it("builds the unsigned transaction with a 5-minute limit, and shows each Leg's max fee from Iris", async () => {
    const { relayer } = relayerWorld();

    const quote = (
      await relayer.quote(quoteRequest({ legs: [{ chain: "base-sepolia", amount: 25_000_000n }] }))
    ).unwrap();

    expect(quote.expiresAt).toBe(START + 300_000);
    expect(JSON.parse(quote.transaction)).toMatchObject({
      owner: OWNER,
      index: 0,
      recipient: OWNER,
      expiresAt: (START + 300_000) / 1000,
      legs: [{ domain: 6, amount: "25000000", maxFee: "3900" }],
    });
    expect(quote.legs).toEqual([
      {
        chain: "base-sepolia",
        name: "Base Sepolia",
        domain: 6,
        amount: "25000000",
        maxFee: "3900",
        feeBps: 1.3,
        balance: "49000000",
      },
    ]);
    expect(quote.recipient).toBe(OWNER);
    expect(quote.warnings).toEqual([]);
  });

  it("takes every chain's whole balance when no Leg is named", async () => {
    const { relayer, script } = relayerWorld();
    script.balances["arc-testnet"] = 3_000_000n;

    const quote = (await relayer.quote(quoteRequest())).unwrap();

    expect(quote.legs.map(({ chain, amount }) => [chain, amount])).toEqual([
      ["base-sepolia", "49000000"],
      ["arc-testnet", "3000000"],
    ]);
  });

  it("warns, and still quotes, when a G… recipient has no USDC trustline", async () => {
    const { relayer, script } = relayerWorld();
    script.trustline = undefined;

    const quote = (await relayer.quote(quoteRequest({ recipient: OTHER_G }))).unwrap();

    expect(quote.warnings).toEqual([
      {
        kind: "noUsdcTrustline",
        recipient: OTHER_G,
        message: expect.stringContaining(OTHER_G),
      },
    ]);
  });

  it.each([STELLAR_TESTNET.usdc, STELLAR_TESTNET.cctpForwarder, "GNOTANADDRESS"])(
    "refuses %s as a recipient",
    async (recipient) => {
      const { relayer } = relayerWorld();

      const quote = await relayer.quote(quoteRequest({ recipient }));

      expect(quote.isErr() && quote.error._tag).toBe("InvalidRecipientError");
    },
  );

  it("doesn't warn about a C… recipient, which needs no trustline", async () => {
    const { relayer, script } = relayerWorld();
    script.trustline = undefined;

    const quote = (
      await relayer.quote(quoteRequest({ recipient: STELLAR_TESTNET.messageTransmitter }))
    ).unwrap();

    expect(quote.warnings).toEqual([]);
  });

  it.each([3, -1, 1.5])(
    "refuses Unified Wallet number %s, because an Owner has numbers 0 to 2",
    async (index) => {
      const { relayer } = relayerWorld();

      const quote = await relayer.quote(quoteRequest({ index }));

      expect(quote.isErr() && quote.error._tag).toBe("InvalidWalletError");
    },
  );

  it("refuses an Owner that isn't a G… address", async () => {
    const { relayer } = relayerWorld();

    const quote = await relayer.quote(quoteRequest({ owner: STELLAR_TESTNET.messageTransmitter }));

    expect(quote.isErr() && quote.error._tag).toBe("InvalidWalletError");
  });

  it("refuses a Withdrawal when no chain holds 1 USDC", async () => {
    const { relayer, script } = relayerWorld();
    script.balances["base-sepolia"] = 10n;

    const quote = await relayer.quote(quoteRequest());

    expect(quote.isErr() && quote.error._tag).toBe("NothingToWithdrawError");
  });
});
