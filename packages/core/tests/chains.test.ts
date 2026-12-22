import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { Asset, StrKey } from "@stellar/stellar-base";
import { bytesToHex } from "viem";
import {
  EVM_TESTNETS,
  RAY_CHAINS,
  RAY_CONTROLLER_DEPLOYMENT,
  RAY_ROUTER_DEPLOYMENT,
  STELLAR_TESTNET,
  contractId,
  evmChains,
  evmTestnet,
  explorerAddress,
  isRayChainName,
  rayChain,
} from "../chains.ts";

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
const CONSTANTS_SOL = read("contracts/evm/src/Constants.sol");
const CONSTANTS_RS = read("contracts/stellar/ray-router/src/constants.rs");
const RAY_ACCOUNT_RS = read("contracts/stellar/ray-account/src/lib.rs");
const RAY_CONTROLLER_RS = read("contracts/stellar/ray-controller/src/constants.rs");

const solidityBytes32 = (name: string) =>
  new RegExp(`${name}\\s*=\\s*(0x[0-9a-f]{64});`).exec(CONSTANTS_SOL)?.[1];
const rustStrkey = (name: string, source = CONSTANTS_RS) =>
  new RegExp(`${name}: &str = "([A-Z0-9]{56})";`).exec(source)?.[1];

describe("RayRouter's contract ID", () => {
  it("is the ID the Stellar CLI predicted for its deployer and salt", () => {
    const id = contractId(RAY_ROUTER_DEPLOYMENT, STELLAR_TESTNET.networkPassphrase);

    expect(id.isOk() && id.value).toBe("CD4MVQGHHMAZZU5LVBJCVXGZDM34K4XDGSV6MSZ2YXQ3KDA5R5ZIPTTA");
    expect(STELLAR_TESTNET.rayRouter).toBe(id.isOk() && id.value);
  });

  it("is the sender RayFactory accepts, so its bytecode holds the right RAY_ROUTER", () => {
    expect(solidityBytes32("RAY_ROUTER")).toBe(
      bytesToHex(StrKey.decodeContract(STELLAR_TESTNET.rayRouter)),
    );
  });

  it("refuses a salt that isn't 32 bytes of hex", () => {
    const id = contractId(
      { ...RAY_ROUTER_DEPLOYMENT, salt: "00" },
      STELLAR_TESTNET.networkPassphrase,
    );

    expect(id.isErr() && id.error._tag).toBe("ContractDeploymentError");
  });
});

describe("RayController's contract ID", () => {
  it("is the ID the Stellar CLI predicted for RayRouter's deployer and salt 2", () => {
    const id = contractId(RAY_CONTROLLER_DEPLOYMENT, STELLAR_TESTNET.networkPassphrase);

    expect(RAY_CONTROLLER_DEPLOYMENT.deployer).toBe(RAY_ROUTER_DEPLOYMENT.deployer);
    expect(id.isOk() && id.value).toBe("CDFFX6EMWSO2IS3HJIGRYRGW4GFJBLOUXQW76PRY44NXWL4DJ2TJTNM5");
    expect(STELLAR_TESTNET.rayController).toBe(id.isOk() && id.value);
  });

  it("is the only caller RayAccount pays for", () => {
    expect(rustStrkey("RAY_CONTROLLER", RAY_ACCOUNT_RS)).toBe(STELLAR_TESTNET.rayController);
  });

  it("calls the RayRouter in core and pays in core's USDC", () => {
    expect(rustStrkey("RAY_ROUTER", RAY_CONTROLLER_RS)).toBe(STELLAR_TESTNET.rayRouter);
    expect(rustStrkey("USDC", RAY_CONTROLLER_RS)).toBe(STELLAR_TESTNET.usdc);
    expect(rustStrkey("USDC", RAY_ACCOUNT_RS)).toBe(STELLAR_TESTNET.usdc);
    expect(rustStrkey("CCTP_FORWARDER", RAY_CONTROLLER_RS)).toBe(STELLAR_TESTNET.cctpForwarder);
  });
});

describe("Circle's Stellar contracts", () => {
  it("are the same in RayRouter, RayFactory and core", () => {
    expect(rustStrkey("MESSAGE_TRANSMITTER")).toBe(STELLAR_TESTNET.messageTransmitter);
    expect(rustStrkey("CCTP_FORWARDER")).toBe(STELLAR_TESTNET.cctpForwarder);
    expect(rustStrkey("USDC")).toBe(STELLAR_TESTNET.usdc);
    expect(solidityBytes32("STELLAR_CCTP_FORWARDER")).toBe(
      bytesToHex(StrKey.decodeContract(STELLAR_TESTNET.cctpForwarder)),
    );
  });

  it("include USDC's Stellar Asset Contract for Circle's testnet issuer", () => {
    expect(
      new Asset("USDC", STELLAR_TESTNET.usdcIssuer).contractId(STELLAR_TESTNET.networkPassphrase),
    ).toBe(STELLAR_TESTNET.usdc);
  });
});

describe("Ray's testnet chains", () => {
  it("are the three EVM chains and Stellar testnet, each with its kind", () => {
    expect(RAY_CHAINS.testnet.map(({ kind, network }) => `${kind} ${network}`)).toEqual([
      "evm eip155:84532",
      "evm eip155:421614",
      "evm eip155:5042002",
      "stellar stellar:testnet",
    ]);
  });

  it("know Stellar testnet's USDC contract, RPC URL and explorer", () => {
    expect(RAY_CHAINS.testnet.find(({ kind }) => kind === "stellar")).toMatchObject({
      name: "Stellar testnet",
      network: "stellar:testnet",
      usdc: "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
      rpcUrl: "https://soroban-testnet.stellar.org",
      explorer: "https://stellar.expert/explorer/testnet",
    });
  });

  it("list only the EVM chains where EVM code reads them", () => {
    expect(EVM_TESTNETS.map(({ network }) => network)).toEqual([
      "eip155:84532",
      "eip155:421614",
      "eip155:5042002",
    ]);
    expect(evmChains("testnet")).toEqual(EVM_TESTNETS);
  });
});

describe("explorerAddress", () => {
  it("links an EVM address to its address page and a Stellar contract to its contract page", () => {
    expect(
      explorerAddress(evmTestnet("base-sepolia"), "0x62961eDcB906CF3c112F97EBb91113A7D00583DD"),
    ).toBe("https://sepolia.basescan.org/address/0x62961eDcB906CF3c112F97EBb91113A7D00583DD");
    expect(
      explorerAddress(STELLAR_TESTNET, "CB2Q5YGE3MXXWHIFQQIDRXB4NNAWHAQSFPDXDVMMGHN6OQV4VONZ3SM7"),
    ).toBe(
      "https://stellar.expert/explorer/testnet/contract/CB2Q5YGE3MXXWHIFQQIDRXB4NNAWHAQSFPDXDVMMGHN6OQV4VONZ3SM7",
    );
    expect(
      explorerAddress(STELLAR_TESTNET, "GCKMTHJQTXYBOFF36LW7QZCFFQFSQLSWQZA4B4IE2CVDICNJYV2KTUDT"),
    ).toBe(
      "https://stellar.expert/explorer/testnet/account/GCKMTHJQTXYBOFF36LW7QZCFFQFSQLSWQZA4B4IE2CVDICNJYV2KTUDT",
    );
  });
});

describe("rayChain", () => {
  it("finds each Ray chain by its slug, and knows no other", () => {
    expect(RAY_CHAINS.testnet.map(({ slug }) => rayChain(slug).name)).toEqual([
      "Base Sepolia",
      "Arbitrum Sepolia",
      "Arc testnet",
      "Stellar testnet",
    ]);
    expect(
      ["stellar-testnet", "base-sepolia", "stellar:testnet", "solana"].map(isRayChainName),
    ).toEqual([true, true, false, false]);
  });
});
