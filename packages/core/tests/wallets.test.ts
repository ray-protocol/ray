import { describe, expect, it } from "vite-plus/test";
import {
  isStellarContractId,
  receivingAddress,
  walletAddressOn,
  walletId,
  WalletIdError,
} from "../wallets.ts";
import vectors from "../../../test-vectors.json" with { type: "json" };

const SPIKE_OWNER = "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP";
const SPIKE_WALLET_ID = "ray_rdh2aj4khsfpktd6epzdntgfszuklo5a";
const SPIKE_RECEIVING_ADDRESS = "0xe807138d58d3fdD0fF9Fab6bcf0751bB291878FB";
const SPIKE_STELLAR_RECEIVING_ADDRESS = "CD4T2BQ4TBMGOWHY5D6VHRJP2VOZ5ZYYBPHZPHIS4FY55IRZRYOT23OL";

describe("walletId", () => {
  it("turns an Owner and a number into the Wallet ID worked out by hand", () => {
    expect(walletId(SPIKE_OWNER, 0)).toBe(SPIKE_WALLET_ID);
  });

  it.for([
    ["CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA", "a C… contract"],
    ["GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PQ", "a bad strkey checksum"],
    ["", "an empty string"],
  ] as const)("rejects an Owner that isn't a G… address: %j, %s", ([owner]) => {
    expect(() => walletId(owner, 0)).toThrow(TypeError);
    expect(() => walletId(owner, 0)).toThrow(/G… Stellar address/);
  });

  it.for([-1, 1.5, 2 ** 32, Number.NaN])("rejects the number %s, which isn't a uint32", (index) => {
    expect(() => walletId(SPIKE_OWNER, index)).toThrow(RangeError);
  });
});

describe("receivingAddress on EVM chains", () => {
  it("turns a Wallet ID into the Receiving address worked out by hand", () => {
    expect(receivingAddress(SPIKE_WALLET_ID, "evm")).toBe(SPIKE_RECEIVING_ADDRESS);
  });

  it.for([
    "rey_rdh2aj4khsfpktd6epzdntgfszuklo5a",
    "RAY_rdh2aj4khsfpktd6epzdntgfszuklo5a",
    "rdh2aj4khsfpktd6epzdntgfszuklo5a",
  ])("rejects the wrong prefix in %s", (id) => {
    expect(() => receivingAddress(id, "evm")).toThrow(WalletIdError);
    expect(() => receivingAddress(id, "evm")).toThrow(/starts with "ray_"/);
  });

  it.for([
    ["ray_sdh2aj4khsfpktd6epzdntgfszuklo5a", "a typo in the walletId part"],
    ["ray_rdh2aj4khsfpktd6epzdntgfszuklo5b", "a typo in the checksum part"],
  ] as const)("rejects a bad checksum: %s, %s", ([id]) => {
    expect(() => receivingAddress(id, "evm")).toThrow(WalletIdError);
    expect(() => receivingAddress(id, "evm")).toThrow(/bad checksum/);
  });

  it.for([
    "ray_rdh2aj4khsfpktd6epzdntgfszuklo5",
    "ray_rdh2aj4khsfpktd6epzdntgfszuklo5aa",
    "ray_rdh2aj4khsfpktd6epzdntgfszuklo51",
    "ray_RDH2AJ4KHSFPKTD6EPZDNTGFSZUKLO5A",
  ])("rejects %s, a wrong length or a character outside a–z and 2–7", (id) => {
    expect(() => receivingAddress(id, "evm")).toThrow(WalletIdError);
    expect(() => receivingAddress(id, "evm")).toThrow(/32 characters from a–z and 2–7/);
  });

  it("throws the exported WalletIdError class", () => {
    expect(() => receivingAddress("ray_", "evm")).toThrow(WalletIdError);
  });
});

describe("isStellarContractId", () => {
  it.for([
    [SPIKE_STELLAR_RECEIVING_ADDRESS, true],
    [SPIKE_OWNER, false],
    ["CD4T2BQ4TBMGOWHY5D6VHRJP2VOZ5ZYYBPHZPHIS4FY55IRZRYOT23OM", false],
    [SPIKE_RECEIVING_ADDRESS, false],
  ] as const)("says whether %s is a C… contract ID: %s", ([value, expected]) => {
    expect(isStellarContractId(value)).toBe(expected);
  });
});

describe("receivingAddress on Stellar", () => {
  it("turns a Wallet ID into the Stellar Receiving address worked out by hand", () => {
    expect(receivingAddress(SPIKE_WALLET_ID, "stellar")).toBe(SPIKE_STELLAR_RECEIVING_ADDRESS);
  });

  it.for([
    ["rdh2aj4khsfpktd6epzdntgfszuklo5a", /starts with "ray_"/],
    ["ray_sdh2aj4khsfpktd6epzdntgfszuklo5a", /bad checksum/],
    ["ray_RDH2AJ4KHSFPKTD6EPZDNTGFSZUKLO5A", /32 characters from a–z and 2–7/],
  ] as const)("rejects %s as it does on EVM chains", ([id, message]) => {
    expect(() => receivingAddress(id, "stellar")).toThrow(WalletIdError);
    expect(() => receivingAddress(id, "stellar")).toThrow(message);
  });
});

describe("shared test vectors", () => {
  it.for(vectors.wallets)("matches $owner number $index", (v) => {
    expect(walletId(v.owner, v.index)).toBe(v.walletId);
    expect(receivingAddress(v.walletId, "evm")).toBe(v.receivingAddress);
    expect(receivingAddress(v.walletId, "stellar")).toBe(v.stellarReceivingAddress);
  });
});

describe("receivingAddress", () => {
  it.for([
    ["evm", SPIKE_RECEIVING_ADDRESS],
    ["stellar", SPIKE_STELLAR_RECEIVING_ADDRESS],
  ] as const)("gives the Receiving address on an %s chain", ([kind, address]) => {
    expect(receivingAddress(SPIKE_WALLET_ID, kind)).toBe(address);
  });
});

describe("walletAddressOn", () => {
  it.for([
    ["evm", SPIKE_RECEIVING_ADDRESS],
    ["stellar", SPIKE_STELLAR_RECEIVING_ADDRESS],
  ] as const)("picks a Unified Wallet's Receiving address on an %s chain", ([kind, address]) => {
    const wallet = {
      receivingAddress: SPIKE_RECEIVING_ADDRESS,
      stellarReceivingAddress: SPIKE_STELLAR_RECEIVING_ADDRESS,
    } as const;

    expect(walletAddressOn(wallet, kind)).toBe(address);
  });
});
