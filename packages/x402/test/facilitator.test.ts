import { once } from "node:events";
import { createServer } from "node:http";
import type { PaymentPayload, PaymentRequirements } from "@x402/core/types";
import { HTTPFacilitatorClient } from "@x402/core/server";
import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { createFacilitator } from "../src/index.ts";
import x402OrgSupported from "./fixtures/x402-org-supported.json" with { type: "json" };

type Seen = { readonly method: string; readonly path: string; readonly authorization: string };

const seen: Array<Seen> = [];

const server = createServer((request, response) => {
  seen.push({
    method: request.method ?? "",
    path: request.url ?? "",
    authorization: request.headers.authorization ?? "",
  });
  response.setHeader("content-type", "application/json");
  const body =
    request.url === "/supported"
      ? x402OrgSupported
      : request.url === "/verify"
        ? { isValid: true, payer: "0x0000000000000000000000000000000000000002" }
        : { success: true, transaction: "0x01", network: "eip155:84532" };
  response.end(JSON.stringify(body));
});

const requirements: PaymentRequirements = {
  scheme: "exact",
  network: "eip155:84532",
  asset: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
  amount: "10000",
  payTo: "0xe807138d58d3fdD0fF9Fab6bcf0751bB291878FB",
  maxTimeoutSeconds: 300,
  extra: { name: "USDC", version: "2" },
};
const payload: PaymentPayload = { x402Version: 2, accepted: requirements, payload: {} };

let url = "";

beforeAll(async () => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  url = `http://127.0.0.1:${typeof address === "object" && address !== null ? address.port : 0}`;
});

afterAll(() => {
  server.close();
});

describe("createFacilitator", () => {
  it("returns a stock HTTPFacilitatorClient that sends the API key as a Bearer token", async () => {
    const facilitator = createFacilitator({ apiKey: "ray_sk_test", url });

    await facilitator.getSupported();
    await facilitator.verify(payload, requirements);
    await facilitator.settle(payload, requirements);

    expect(facilitator).toBeInstanceOf(HTTPFacilitatorClient);
    expect(seen).toEqual([
      { method: "GET", path: "/supported", authorization: "Bearer ray_sk_test" },
      { method: "POST", path: "/verify", authorization: "Bearer ray_sk_test" },
      { method: "POST", path: "/settle", authorization: "Bearer ray_sk_test" },
    ]);
  });
});
