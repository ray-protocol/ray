import type { FacilitatorEvmSigner } from "@x402/evm";
import { ExactEvmScheme } from "@x402/evm/exact/client";
import type { PaymentRequirements } from "@x402/core/types";
import { env, exports } from "cloudflare:workers";
import { encodeAbiParameters, isAddress, pad, toEventSelector } from "viem";
import type { Address, Hex, Log } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { describe, expect, it } from "vite-plus/test";
import { createApp } from "../src/app.ts";
import { facilitatorWith } from "../src/evm.ts";
import type { RayEvmChain } from "../src/evm.ts";

const SPIKE_OWNER = "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP";
const SPIKE_WALLET_1 = "0x62961eDcB906CF3c112F97EBb91113A7D00583DD";
const ARC_USDC = "0x3600000000000000000000000000000000000000";
const FACILITATOR = "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";
const BUYER = privateKeyToAccount(
  "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
);
const SETTLEMENT: Hex = `0x${"ab".repeat(32)}`;
const USDC_CODE: Hex = "0x6080604052";

const isAddressValue = (value: unknown): value is Address =>
  typeof value === "string" && isAddress(value);

type Sent = { readonly chain: RayEvmChain["network"]; readonly functionName: string };

type FakeChains = {
  readonly signerFor: (chain: RayEvmChain) => FacilitatorEvmSigner;
  readonly sent: () => ReadonlyArray<Sent>;
};

function fakeChains(): FakeChains {
  const sent: Array<Sent> = [];
  const signerFor = ({ network }: RayEvmChain): FacilitatorEvmSigner => {
    const transfers: Array<ReadonlyArray<unknown>> = [];
    return {
      getAddresses: () => [FACILITATOR],
      getCode: ({ address }) => Promise.resolve(address === ARC_USDC ? USDC_CODE : undefined),
      readContract: ({ functionName }) =>
        functionName === "transferWithAuthorization"
          ? Promise.resolve(undefined)
          : Promise.reject(new Error(`the fake chain has no ${functionName}`)),
      verifyTypedData: () => Promise.reject(new Error("not called by @x402/evm 2.34.0")),
      writeContract: ({ functionName, args }) => {
        sent.push({ chain: network, functionName });
        transfers.push(args);
        return Promise.resolve(SETTLEMENT);
      },
      sendTransaction: () => Promise.reject(new Error("no ERC-6492 deployments")),
      waitForTransactionReceipt: () => {
        const [from, to, value] = transfers.at(-1) ?? [];
        return Promise.resolve({
          status: "success",
          logs:
            isAddressValue(from) && isAddressValue(to) && typeof value === "bigint"
              ? [transferLog(from, to, value)]
              : [],
        });
      },
    };
  };
  return { signerFor, sent: () => sent };
}

function transferLog(from: Address, to: Address, value: bigint): Log {
  return {
    address: ARC_USDC,
    topics: [toEventSelector("Transfer(address,address,uint256)"), pad(from), pad(to)],
    data: encodeAbiParameters([{ type: "uint256" }], [value]),
    blockHash: null,
    blockNumber: null,
    logIndex: null,
    transactionHash: SETTLEMENT,
    transactionIndex: null,
    removed: false,
  };
}

const arcRequirements: PaymentRequirements = {
  scheme: "exact",
  network: "eip155:5042002",
  asset: ARC_USDC,
  amount: "10000",
  payTo: SPIKE_WALLET_1,
  maxTimeoutSeconds: 300,
  extra: { name: "USDC", version: "2" },
};

async function issueApiKey(): Promise<string> {
  const response = await exports.default.fetch(
    `https://facilitator.test/owners/${SPIKE_OWNER}/api-keys`,
    { method: "POST", headers: { Authorization: `Bearer ${env.SEED_TOKEN}` } },
  );
  const answer: unknown = await response.json();
  return typeof answer === "object" && answer !== null && "apiKey" in answer
    ? String(answer.apiKey)
    : "";
}

describe("a Buyer's payment to the Owner's Receiving address on Arc testnet", () => {
  it("verifies, then settles with one transferWithAuthorization sent by the Facilitator", async () => {
    const chains = fakeChains();
    const app = createApp((bindings) => facilitatorWith(chains.signerFor, bindings));
    const apiKey = await issueApiKey();
    const { payload } = await new ExactEvmScheme(BUYER).createPaymentPayload(2, arcRequirements);
    const body = JSON.stringify({
      x402Version: 2,
      paymentPayload: { x402Version: 2, accepted: arcRequirements, payload },
      paymentRequirements: arcRequirements,
    });
    const post = (path: string) =>
      app.request(
        path,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
          body,
        },
        env,
      );

    const verified = await post("/verify");
    const settled = await post("/settle");

    expect(await verified.json()).toEqual({ isValid: true, payer: BUYER.address });
    expect(await settled.json()).toEqual({
      success: true,
      transaction: SETTLEMENT,
      network: "eip155:5042002",
      payer: BUYER.address,
    });
    expect(chains.sent()).toEqual([
      { chain: "eip155:5042002", functionName: "transferWithAuthorization" },
    ]);
  });
});
