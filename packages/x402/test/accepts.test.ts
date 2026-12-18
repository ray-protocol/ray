import type { FacilitatorClient } from "@x402/core/server";
import type { SupportedResponse } from "@x402/core/types";
import { describe, expect, it } from "vite-plus/test";
import { accepts } from "../src/index.ts";
import type { AcceptsOptions } from "../src/index.ts";
import x402OrgSupported from "./fixtures/x402-org-supported.json" with { type: "json" };

const SPIKE_WALLET_ID = "ray_rdh2aj4khsfpktd6epzdntgfszuklo5a";
const SPIKE_RECEIVING_ADDRESS = "0xe807138d58d3fdD0fF9Fab6bcf0751bB291878FB";

type FakeFacilitator = FacilitatorClient & { readonly supportedCalls: () => number };

function fakeFacilitator(answer: () => Promise<SupportedResponse>): FakeFacilitator {
  let calls = 0;
  return {
    getSupported: () => {
      calls += 1;
      return answer();
    },
    verify: () => Promise.reject(new Error("accepts() must not verify")),
    settle: () => Promise.reject(new Error("accepts() must not settle")),
    supportedCalls: () => calls,
  };
}

const supporting = (...networks: ReadonlyArray<`${string}:${string}`>): SupportedResponse => ({
  kinds: networks.map((network) => ({ x402Version: 2, scheme: "exact", network })),
  extensions: [],
  signers: { "eip155:*": ["0x0000000000000000000000000000000000000001"] },
});

const isNetwork = (network: string): network is `${string}:${string}` => network.includes(":");

type JavaScriptCall = Omit<AcceptsOptions, "env"> & { readonly env: unknown };

const fromJavaScript = (input: JavaScriptCall): input is AcceptsOptions => "env" in input;

const baseSepoliaOnly = () =>
  fakeFacilitator(() =>
    Promise.resolve({
      ...x402OrgSupported,
      kinds: x402OrgSupported.kinds.flatMap((kind) =>
        isNetwork(kind.network) ? [{ ...kind, network: kind.network }] : [],
      ),
    }),
  );

describe("accepts", () => {
  it("offers only Base Sepolia through a facilitator that supports only Base Sepolia", async () => {
    const options = await accepts({
      walletId: SPIKE_WALLET_ID,
      price: "$0.01",
      env: "testnet",
      facilitator: baseSepoliaOnly(),
    });

    expect(options).toEqual([
      {
        scheme: "exact",
        network: "eip155:84532",
        price: "$0.01",
        payTo: SPIKE_RECEIVING_ADDRESS,
      },
    ]);
  });

  it("covers the chains of both facilitators, each once, in Ray's chain order", async () => {
    const options = await accepts({
      walletId: SPIKE_WALLET_ID,
      price: "$0.01",
      env: "testnet",
      facilitator: [
        fakeFacilitator(() => Promise.resolve(supporting("eip155:5042002", "eip155:84532"))),
        baseSepoliaOnly(),
        fakeFacilitator(() => Promise.resolve(supporting("eip155:421614"))),
      ],
    });

    expect(options.map((option) => option.network)).toEqual([
      "eip155:84532",
      "eip155:421614",
      "eip155:5042002",
    ]);
    expect(options.every((option) => option.payTo === SPIKE_RECEIVING_ADDRESS)).toBe(true);
  });

  it("asks each facilitator for its chains only once per process", async () => {
    const facilitator = baseSepoliaOnly();
    const call = () =>
      accepts({ walletId: SPIKE_WALLET_ID, price: "$0.01", env: "testnet", facilitator });

    await Promise.all([call(), call()]);
    await call();

    expect(facilitator.supportedCalls()).toBe(1);
  });

  it("asks a facilitator again after its getSupported() failed", async () => {
    let answers = 0;
    const flaky = fakeFacilitator(() => {
      answers += 1;
      return answers === 1
        ? Promise.reject(new Error("Facilitator getSupported failed (503)"))
        : Promise.resolve(supporting("eip155:84532"));
    });
    const call = () =>
      accepts({ walletId: SPIKE_WALLET_ID, price: "$0.01", env: "testnet", facilitator: flaky });

    await expect(call()).rejects.toMatchObject({ _tag: "FacilitatorSupportedError" });
    expect((await call()).map((option) => option.network)).toEqual(["eip155:84532"]);
    await call();

    expect(flaky.supportedCalls()).toBe(2);
  });

  it("ignores chains that aren't Ray chains, other schemes and x402 v1", async () => {
    const options = accepts({
      walletId: SPIKE_WALLET_ID,
      price: "$0.01",
      env: "testnet",
      facilitator: fakeFacilitator(() =>
        Promise.resolve({
          kinds: [
            { x402Version: 2, scheme: "exact", network: "eip155:8453" },
            { x402Version: 2, scheme: "upto", network: "eip155:421614" },
            { x402Version: 1, scheme: "exact", network: "eip155:5042002" },
          ],
          extensions: [],
          signers: {},
        }),
      ),
    });

    await expect(options).rejects.toMatchObject({ _tag: "NoRayChainError" });
  });

  it.for([undefined, "", "mainnet"])("throws when env is %j", async (env) => {
    const input = {
      walletId: SPIKE_WALLET_ID,
      price: "$0.01",
      env,
      facilitator: baseSepoliaOnly(),
    };
    expect(fromJavaScript(input)).toBe(true);
    const options = fromJavaScript(input) ? accepts(input) : Promise.resolve([]);

    await expect(options).rejects.toMatchObject({ _tag: "UnknownEnvError" });
    await expect(options).rejects.toThrow(/env must be "testnet"/);
  });

  it("throws when getSupported() fails", async () => {
    const options = accepts({
      walletId: SPIKE_WALLET_ID,
      price: "$0.01",
      env: "testnet",
      facilitator: [
        baseSepoliaOnly(),
        fakeFacilitator(() => Promise.reject(new Error("Facilitator getSupported failed (401)"))),
      ],
    });

    await expect(options).rejects.toMatchObject({ _tag: "FacilitatorSupportedError" });
    await expect(options).rejects.toThrow(/401/);
  });
});
