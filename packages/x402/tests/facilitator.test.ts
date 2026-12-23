import { HTTPFacilitatorClient } from "@x402/core/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { accepts } from "../index.ts";
import raySupported from "./fixtures/ray-testnet-supported.json" with { type: "json" };

const TESTNET_FACILITATOR_URL = "https://testnet-facilitator.useray.xyz";
const API_KEY = "ray_sk_test";
const SPIKE_WALLET_ID = "ray_rdh2aj4khsfpktd6epzdntgfszuklo5a";
const SPIKE_RECEIVING_ADDRESS = "0xe807138d58d3fdD0fF9Fab6bcf0751bB291878FB";
const SPIKE_STELLAR_RECEIVING_ADDRESS = "CD4T2BQ4TBMGOWHY5D6VHRJP2VOZ5ZYYBPHZPHIS4FY55IRZRYOT23OL";

type Seen = { readonly method: string; readonly url: string; readonly authorization: string };

const seen: Array<Seen> = [];

const rayTestnetFacilitator = vi.fn<typeof fetch>((input, init) => {
  const request = new Request(input, init);
  const authorization = request.headers.get("authorization") ?? "";
  seen.push({ method: request.method, url: request.url, authorization });
  const known =
    request.url === `${TESTNET_FACILITATOR_URL}/supported` && authorization === `Bearer ${API_KEY}`;
  return Promise.resolve(
    known ? Response.json(raySupported) : Response.json({ error: "unauthorized" }, { status: 401 }),
  );
});

beforeEach(() => {
  seen.length = 0;
  vi.stubGlobal("fetch", rayTestnetFacilitator);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a stock Facilitator client", () => {
  it("offers every Ray testnet chain from Ray's testnet Facilitator, asked with the API key as a Bearer header", async () => {
    const headers = { Authorization: `Bearer ${API_KEY}` };
    const facilitator = new HTTPFacilitatorClient({
      url: TESTNET_FACILITATOR_URL,
      createAuthHeaders: () =>
        Promise.resolve({ verify: headers, settle: headers, supported: headers }),
    });

    const options = await accepts({
      walletId: SPIKE_WALLET_ID,
      price: "$0.01",
      env: "testnet",
      facilitator,
    });

    expect(seen).toEqual([
      {
        method: "GET",
        url: `${TESTNET_FACILITATOR_URL}/supported`,
        authorization: `Bearer ${API_KEY}`,
      },
    ]);
    expect(options).toEqual([
      { scheme: "exact", network: "eip155:84532", price: "$0.01", payTo: SPIKE_RECEIVING_ADDRESS },
      { scheme: "exact", network: "eip155:421614", price: "$0.01", payTo: SPIKE_RECEIVING_ADDRESS },
      {
        scheme: "exact",
        network: "eip155:5042002",
        price: "$0.01",
        payTo: SPIKE_RECEIVING_ADDRESS,
      },
      {
        scheme: "exact",
        network: "stellar:testnet",
        price: "$0.01",
        payTo: SPIKE_STELLAR_RECEIVING_ADDRESS,
      },
    ]);
  });

  it("is the Seller's to build, so the SDK has no createFacilitator", async () => {
    expect(Object.keys(await import("../index.ts"))).not.toContain("createFacilitator");
  });
});
