import { Result } from "better-result";
import type { Address, Hex } from "viem";
import { describe, expect, it } from "vite-plus/test";
import { createActivityService } from "../activity.ts";
import type {
  BlockRange,
  StellarUsdcReader,
  UsdcReader,
  UsdcTransfer,
  WalletAddresses,
} from "../activity.ts";
import { RAY_CHAINS, STELLAR_TESTNET, evmTestnet } from "../chains.ts";
import { createPaymentService } from "../payments.ts";
import type { Settlement } from "../payments.ts";
import { usdcDecimal, usdcOn } from "../usdc.ts";
import type { EvmChainName } from "../chains.ts";
import { EvmRpcError, StellarRpcError } from "../withdrawals.ts";
import { testDatabase } from "./database.ts";

const WALLET: Address = "0x62961eDcB906CF3c112F97EBb91113A7D00583DD";
const STELLAR_OWNER = "GCKMTHJQTXYBOFF36LW7QZCFFQFSQLSWQZA4B4IE2CVDICNJYV2KTUDT";
const STELLAR_WALLET = "CB2Q5YGE3MXXWHIFQQIDRXB4NNAWHAQSFPDXDVMMGHN6OQV4VONZ3SM7";
const OTHER_STELLAR_WALLET = "CCKAA6AQVMCNZ54LM7PHQDIFZQSKVQBJWHN2UXIDQCCSJ23ZNNGHT3YR";
const STELLAR_BUYER = "GDA3MFDMJZY4PNT7N7OPQJUIY64VQNOS36YFRIT2NDWPPONWXVJVHSCH";
const ADDRESSES: WalletAddresses = {
  receivingAddress: WALLET,
  stellarReceivingAddress: STELLAR_WALLET,
};
const OTHER_WALLET: Address = "0x1bfD4A5235115358Bdc78Ab9bce1D0357fad6229";
const BUYER: Address = "0x721b6Cc64636C97ca54abD0E887669Db1F9781D3";
const BASE_FIRST_BLOCK = 73_438_656;

type Sent = UsdcTransfer & { readonly to: Address };

type FakeChain = {
  head: number;
  balance: bigint;
  answers: boolean;
  logsAnswer: (range: BlockRange) => boolean;
  sent: Array<Sent>;
  readonly asked: Array<BlockRange>;
};

const hash = (n: number): Hex => `0x${n.toString(16).padStart(64, "0")}`;

const transfer = (at: number, amount: bigint, to: Address = WALLET): Sent => ({
  to,
  transactionHash: hash(at),
  logIndex: 1,
  sender: BUYER,
  amount,
  blockNumber: at,
  paidAt: 1_797_630_000_000 + at,
});

function fakeChain(name: EvmChainName, maxBlockRange: number, maxRangesPerRead: number) {
  const state: FakeChain = {
    head: evmTestnet(name).paymentsFromBlock + 10,
    balance: 0n,
    answers: true,
    logsAnswer: () => true,
    sent: [],
    asked: [],
  };
  const down = () =>
    Result.err(
      new EvmRpcError({ chain: name, operation: "eth_getLogs", message: "timeout", cause: 0 }),
    );
  const reader: UsdcReader = {
    chain: evmTestnet(name),
    maxBlockRange,
    maxRangesPerRead,
    head: () => Promise.resolve(state.answers ? Result.ok(state.head) : down()),
    balanceOf: () => Promise.resolve(state.answers ? Result.ok(state.balance) : down()),
    transfersTo: (holder, range) => {
      state.asked.push(range);
      if (!state.answers || !state.logsAnswer(range)) {
        return Promise.resolve(down());
      }
      return Promise.resolve(
        Result.ok(
          state.sent
            .filter(
              (sent) =>
                sent.to === holder &&
                sent.blockNumber >= range.fromBlock &&
                sent.blockNumber <= range.toBlock,
            )
            .map(({ to: _to, ...log }) => log),
        ),
      );
    },
  };
  return { state, reader };
}

function fakeStellar() {
  const state = { balance: 0n, answers: true, asked: new Array<string>() };
  const reader: StellarUsdcReader = {
    chain: STELLAR_TESTNET,
    balance: (holder) => {
      state.asked.push(holder);
      return Promise.resolve(
        state.answers
          ? Result.ok(state.balance)
          : Result.err(
              new StellarRpcError({
                operation: "getLedgerEntries",
                message: "Stellar RPC getLedgerEntries failed: timeout",
                cause: 0,
              }),
            ),
      );
    },
  };
  return { state, reader };
}

const stellarPayment = (amount: string, payTo: string) => {
  const requirements = {
    scheme: "exact",
    network: "stellar:testnet",
    asset: STELLAR_TESTNET.usdc,
    amount,
    payTo,
    maxTimeoutSeconds: 300,
    extra: { areFeesSponsored: true },
  } as const;
  return {
    x402Version: 2,
    paymentPayload: { x402Version: 2, accepted: requirements, payload: { transaction: "AAAA" } },
    paymentRequirements: requirements,
  };
};

const setUp = (maxBlockRange = 1000, maxRangesPerRead = 10) => {
  const chains = {
    "base-sepolia": fakeChain("base-sepolia", maxBlockRange, maxRangesPerRead),
    "arbitrum-sepolia": fakeChain("arbitrum-sepolia", maxBlockRange, maxRangesPerRead),
    "arc-testnet": fakeChain("arc-testnet", maxBlockRange, maxRangesPerRead),
  };
  const stellar = fakeStellar();
  const db = testDatabase();
  const activity = createActivityService({
    db,
    readers: {
      "base-sepolia": chains["base-sepolia"].reader,
      "arbitrum-sepolia": chains["arbitrum-sepolia"].reader,
      "arc-testnet": chains["arc-testnet"].reader,
    },
    stellar: stellar.reader,
  });
  const settleOnStellar = async (n: number, amount: string, payTo: string = STELLAR_WALLET) => {
    const settled = await createPaymentService({
      db,
      settlement: settledOnStellar(n),
      stellar: {
        landed: () =>
          Promise.resolve(Result.ok({ ledger: SETTLED_LEDGER + n, paidAt: SETTLED_AT_MS + n })),
      },
    }).settle(STELLAR_OWNER, stellarPayment(amount, payTo));
    expect(settled.isOk()).toBe(true);
  };
  return {
    base: chains["base-sepolia"].state,
    chains,
    stellar: stellar.state,
    settleOnStellar,
    activity,
  };
};

const SETTLED_LEDGER = 6_382_100;
const SETTLED_AT_MS = 1_797_934_827_000;
const stellarHash = (n: number) => n.toString(16).padStart(64, "0");

function settledOnStellar(n: number): Settlement {
  return {
    getSupported: () => ({ kinds: [], extensions: [], signers: {} }),
    verify: () => Promise.resolve({ isValid: true, payer: STELLAR_BUYER }),
    settle: () =>
      Promise.resolve({
        success: true,
        transaction: stellarHash(n),
        network: "stellar:testnet",
        payer: STELLAR_BUYER,
      }),
  };
}

describe("a Unified Wallet's payments", () => {
  it("lists a USDC transfer into the Receiving address with its sender, amount, time and explorer link", async () => {
    const { base, activity } = setUp();
    base.sent.push(transfer(BASE_FIRST_BLOCK + 5, 10_000n));

    const read = (await activity.activity(ADDRESSES)).unwrap();

    expect(read.payments).toEqual([
      {
        chain: "base-sepolia",
        transactionHash: hash(BASE_FIRST_BLOCK + 5),
        logIndex: 1,
        sender: BUYER,
        amount: "10000",
        paidAt: 1_797_630_000_000 + BASE_FIRST_BLOCK + 5,
        explorer: `https://sepolia.basescan.org/tx/${hash(BASE_FIRST_BLOCK + 5)}`,
      },
    ]);
  });

  it("adds a payment made after the last read, and reads only the newer blocks", async () => {
    const { base, activity } = setUp();
    base.head = BASE_FIRST_BLOCK + 300;
    base.sent.push(transfer(BASE_FIRST_BLOCK + 5, 10_000n));
    await activity.activity(ADDRESSES);
    base.head = BASE_FIRST_BLOCK + 500;
    base.sent.push(transfer(BASE_FIRST_BLOCK + 400, 25_000n));
    base.asked.length = 0;

    const read = (await activity.activity(ADDRESSES)).unwrap();

    expect(read.payments.map((payment) => payment.amount)).toEqual(["25000", "10000"]);
    expect(base.asked).toEqual([
      { fromBlock: BASE_FIRST_BLOCK + 237, toBlock: BASE_FIRST_BLOCK + 500 },
    ]);
  });

  it("also lists a transfer that no facilitator settled", async () => {
    const { chains, activity } = setUp();
    chains["arc-testnet"].state.sent.push({
      ...transfer(78_003_402 + 3, 5_000_000n),
      sender: OTHER_WALLET,
    });

    const read = (await activity.activity(ADDRESSES)).unwrap();

    expect(read.payments).toMatchObject([
      { chain: "arc-testnet", sender: OTHER_WALLET, amount: "5000000" },
    ]);
    expect(read.payments[0]?.explorer).toBe(
      `https://testnet.arcscan.app/tx/${hash(78_003_402 + 3)}`,
    );
  });

  it("lists a Stellar payment that Ray's Facilitator settled, with its ledger time and Stellar Expert link", async () => {
    const { settleOnStellar, activity } = setUp();
    await settleOnStellar(1, "100001");

    const read = (await activity.activity(ADDRESSES)).unwrap();

    expect(read.payments).toEqual([
      {
        chain: "stellar-testnet",
        transactionHash: stellarHash(1),
        logIndex: 0,
        sender: STELLAR_BUYER,
        amount: "100001",
        paidAt: SETTLED_AT_MS + 1,
        explorer: `https://stellar.expert/explorer/testnet/tx/${stellarHash(1)}`,
      },
    ]);
  });

  it("lists Stellar and EVM payments together, newest first", async () => {
    const { base, settleOnStellar, activity } = setUp();
    base.sent.push({ ...transfer(BASE_FIRST_BLOCK + 5, 10_000n), paidAt: SETTLED_AT_MS + 2 });
    await settleOnStellar(1, "100001");
    await settleOnStellar(3, "5000000");

    const read = (await activity.activity(ADDRESSES)).unwrap();

    expect(read.payments.map(({ chain, amount }) => [chain, amount])).toEqual([
      ["stellar-testnet", "5000000"],
      ["base-sepolia", "10000"],
      ["stellar-testnet", "100001"],
    ]);
  });

  it("lists a Stellar payment once when the Facilitator settles it twice", async () => {
    const { settleOnStellar, activity } = setUp();
    await settleOnStellar(1, "100001");
    await settleOnStellar(1, "100001");

    const read = (await activity.activity(ADDRESSES)).unwrap();

    expect(read.payments).toHaveLength(1);
  });

  it("lists only Stellar payments into this Stellar Receiving address", async () => {
    const { settleOnStellar, activity } = setUp();
    await settleOnStellar(1, "100001", OTHER_STELLAR_WALLET);

    const read = (await activity.activity(ADDRESSES)).unwrap();

    expect(read.payments).toEqual([]);
  });

  it("lists only transfers into this Receiving address", async () => {
    const { base, activity } = setUp();
    base.sent.push(transfer(BASE_FIRST_BLOCK + 5, 10_000n, OTHER_WALLET));

    const read = (await activity.activity(ADDRESSES)).unwrap();

    expect(read.payments).toEqual([]);
  });

  it("reads the newest blocks first, then the older ones a few ranges per read", async () => {
    const { base, activity } = setUp(100, 3);
    base.head = BASE_FIRST_BLOCK + 999;
    base.sent.push(transfer(BASE_FIRST_BLOCK + 990, 2n), transfer(BASE_FIRST_BLOCK + 50, 1n));

    const first = (await activity.activity(ADDRESSES)).unwrap();
    const asked = [...base.asked];
    await activity.activity(ADDRESSES);
    await activity.activity(ADDRESSES);
    await activity.activity(ADDRESSES);
    const last = (await activity.activity(ADDRESSES)).unwrap();

    expect(asked).toEqual([
      { fromBlock: BASE_FIRST_BLOCK + 900, toBlock: BASE_FIRST_BLOCK + 999 },
      { fromBlock: BASE_FIRST_BLOCK + 800, toBlock: BASE_FIRST_BLOCK + 899 },
      { fromBlock: BASE_FIRST_BLOCK + 700, toBlock: BASE_FIRST_BLOCK + 799 },
    ]);
    expect(first.payments.map((payment) => payment.amount)).toEqual(["2"]);
    expect(first.chains[0]?.scan).toBe("behind");
    expect(last.payments.map((payment) => payment.amount)).toEqual(["2", "1"]);
    expect(last.chains[0]?.scan).toBe("done");
  });

  it("keeps what a read got, and reads a range that failed again later", async () => {
    const { base, activity } = setUp(100, 3);
    base.head = BASE_FIRST_BLOCK + 299;
    base.logsAnswer = (range) => range.fromBlock !== BASE_FIRST_BLOCK + 100;
    base.sent.push(transfer(BASE_FIRST_BLOCK + 250, 3n), transfer(BASE_FIRST_BLOCK + 150, 2n));

    const first = (await activity.activity(ADDRESSES)).unwrap();
    base.logsAnswer = () => true;
    const second = (await activity.activity(ADDRESSES)).unwrap();

    expect(first.payments.map((payment) => payment.amount)).toEqual(["3"]);
    expect(first.chains[0]?.scan).toBe("behind");
    expect(second.payments.map((payment) => payment.amount)).toEqual(["3", "2"]);
    expect(second.chains[0]?.scan).toBe("done");
  });

  it("keeps a saved payment when the RPC later answers no logs for its block", async () => {
    const { base, activity } = setUp();
    base.sent.push(transfer(BASE_FIRST_BLOCK + 9, 10_000n));
    await activity.activity(ADDRESSES);
    base.sent.length = 0;
    base.head = BASE_FIRST_BLOCK + 20;

    const read = (await activity.activity(ADDRESSES)).unwrap();

    expect(read.payments.map((payment) => payment.amount)).toEqual(["10000"]);
  });

  it("shows the newest 100 payments and says there are more", async () => {
    const { base, activity } = setUp();
    base.head = BASE_FIRST_BLOCK + 200;
    base.sent.push(
      ...Array.from({ length: 101 }, (_, n) => transfer(BASE_FIRST_BLOCK + n, BigInt(n + 1))),
    );

    const read = (await activity.activity(ADDRESSES)).unwrap();

    expect(read.payments).toHaveLength(100);
    expect(read.payments[0]?.amount).toBe("101");
    expect(read.more).toBe(true);
  });
});

describe("a Unified Wallet's balances", () => {
  it("are read from USDC on the three EVM chains and Stellar together, with their total", async () => {
    const { chains, stellar, activity } = setUp();
    chains["base-sepolia"].state.balance = 10_000n;
    chains["arbitrum-sepolia"].state.balance = 20_000n;
    stellar.balance = 1_000_001n;

    const balances = await activity.balances(ADDRESSES);
    const read = (await activity.activity(ADDRESSES)).unwrap();

    expect(balances).toEqual([
      { status: "read", chain: "base-sepolia", balance: "10000" },
      { status: "read", chain: "arbitrum-sepolia", balance: "20000" },
      { status: "read", chain: "arc-testnet", balance: "0" },
      { status: "read", chain: "stellar-testnet", balance: "1000001" },
    ]);
    expect(read.chains.map((chain) => chain.balance)).toEqual(balances);
    expect(read.chains.map((chain) => chain.scan)).toEqual(["done", "done", "done", "saved"]);
    expect(read.total).toEqual({ units: "1300001", decimals: 7 });
    expect(stellar.asked).toEqual([STELLAR_WALLET, STELLAR_WALLET]);
    expect(RAY_CHAINS.testnet.map((chain) => chain.slug)).toEqual(balances.map((b) => b.chain));
  });

  it("keep the EVM balances and their total when Stellar doesn't answer", async () => {
    const { chains, stellar, activity } = setUp();
    chains["base-sepolia"].state.balance = 10_000n;
    stellar.balance = 1_000_001n;
    stellar.answers = false;

    const balances = await activity.balances(ADDRESSES);
    const read = (await activity.activity(ADDRESSES)).unwrap();

    expect(balances).toEqual([
      { status: "read", chain: "base-sepolia", balance: "10000" },
      { status: "read", chain: "arbitrum-sepolia", balance: "0" },
      { status: "read", chain: "arc-testnet", balance: "0" },
      { status: "unread", chain: "stellar-testnet" },
    ]);
    expect(read.chains[3]).toEqual({
      balance: { status: "unread", chain: "stellar-testnet" },
      scan: "saved",
    });
    expect(read.total).toEqual({ units: "10000", decimals: 6 });
  });

  it("total in Stellar's 7 decimals once Stellar answers, even with no Stellar USDC", async () => {
    const { chains, activity } = setUp();
    chains["arc-testnet"].state.balance = 49_000_000n;

    const read = (await activity.activity(ADDRESSES)).unwrap();

    expect(read.total).toEqual({ units: "490000000", decimals: 7 });
  });

  it("name a chain that doesn't answer, and keep its saved payments and the other chains", async () => {
    const { base, chains, activity } = setUp();
    base.sent.push(transfer(BASE_FIRST_BLOCK + 5, 10_000n));
    base.balance = 7n;
    chains["arbitrum-sepolia"].state.balance = 3n;
    await activity.activity(ADDRESSES);
    base.answers = false;

    const balances = await activity.balances(ADDRESSES);
    const read = (await activity.activity(ADDRESSES)).unwrap();

    expect(balances[0]).toEqual({ status: "unread", chain: "base-sepolia" });
    expect(balances[1]).toEqual({ status: "read", chain: "arbitrum-sepolia", balance: "3" });
    expect(read.chains[0]).toEqual({
      balance: { status: "unread", chain: "base-sepolia" },
      scan: "failed",
    });
    expect(read.total).toEqual({ units: "30", decimals: 7 });
    expect(read.payments.map((payment) => payment.amount)).toEqual(["10000"]);
  });

  it("say the newest blocks failed only when the newest range didn't answer", async () => {
    const { base, activity } = setUp(100, 3);
    base.head = BASE_FIRST_BLOCK + 299;
    base.logsAnswer = (range) => range.toBlock !== BASE_FIRST_BLOCK + 299;

    const read = (await activity.activity(ADDRESSES)).unwrap();

    expect(read.chains[0]?.scan).toBe("failed");
  });

  it("still show a chain's balance when its logs fail", async () => {
    const { base, activity } = setUp();
    base.balance = 7n;
    base.logsAnswer = () => false;

    const read = (await activity.activity(ADDRESSES)).unwrap();

    expect(read.chains[0]).toEqual({
      balance: { status: "read", chain: "base-sepolia", balance: "7" },
      scan: "failed",
    });
  });
});

describe("USDC amounts", () => {
  it("are written as exact decimals with 6 places", () => {
    expect(
      ["10000", "0", "1", "49000000", "123456789012345678"].map((units) =>
        usdcDecimal(usdcOn("base-sepolia", units)),
      ),
    ).toEqual(["0.010000", "0.000000", "0.000001", "49.000000", "123456789012.345678"]);
  });
});
