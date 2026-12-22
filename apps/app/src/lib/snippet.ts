import { truncateMiddle } from "./format.ts";
import { FACILITATOR_URL } from "./facilitator-url.ts";

export function integrationSnippet(walletId: string): string {
  return `import { accepts, createFacilitator } from "@rayprotocol/x402";
import { x402ResourceServer } from "@x402/core/server";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { paymentMiddleware } from "@x402/hono";
import { ExactStellarScheme } from "@x402/stellar/exact/server";
import { Hono } from "hono";

const facilitator = createFacilitator({
  apiKey: process.env.RAY_API_KEY!,
  url: "${FACILITATOR_URL}",
});

const routes = {
  "GET /weather": {
    accepts: await accepts({
      walletId: "${walletId}",
      price: "$0.01",
      env: "testnet",
      facilitator,
    }),
  },
};

const server = new x402ResourceServer(facilitator)
  .register("eip155:*", new ExactEvmScheme())
  .register("stellar:*", new ExactStellarScheme());

export const app = new Hono()
  .use(paymentMiddleware(routes, server))
  .get("/weather", (c) => c.json({ forecast: "sunny" }));
`;
}

export const shortAddress = (address: string): string => truncateMiddle(address, 4, 4);
