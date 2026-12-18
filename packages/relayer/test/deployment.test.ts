import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { StrKey } from "@stellar/stellar-sdk";
import { bytesToHex } from "viem";
import { RAY_ROUTER_DEPLOYMENT, contractId, STELLAR_TESTNET } from "../src/index.ts";

const CONSTANTS_SOL = readFileSync(
  new URL("../../../contracts/evm/src/Constants.sol", import.meta.url),
  "utf8",
);

describe("RayRouter's contract ID", () => {
  it("is the ID the Stellar CLI predicted for its deployer and salt", () => {
    expect(contractId(RAY_ROUTER_DEPLOYMENT, STELLAR_TESTNET.networkPassphrase)).toBe(
      "CD4MVQGHHMAZZU5LVBJCVXGZDM34K4XDGSV6MSZ2YXQ3KDA5R5ZIPTTA",
    );
  });

  it("is the sender RayFactory accepts, so its bytecode holds the right RAY_ROUTER", () => {
    const sender = /RAY_ROUTER\s*=\s*(0x[0-9a-f]{64});/.exec(CONSTANTS_SOL)?.[1];

    expect(sender).toBe(bytesToHex(StrKey.decodeContract(STELLAR_TESTNET.rayRouter)));
  });
});
