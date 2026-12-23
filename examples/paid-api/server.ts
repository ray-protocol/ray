import { existsSync } from "node:fs";
import { serve } from "@hono/node-server";
import { accepts } from "@rayprotocol/x402";
import { HTTPFacilitatorClient, x402ResourceServer } from "@x402/core/server";
import { ExactEvmScheme } from "@x402/evm/exact/server";
import { paymentMiddleware } from "@x402/hono";
import { ExactStellarScheme } from "@x402/stellar/exact/server";
import { Hono } from "hono";

const ENV_FILE = new URL(".env", import.meta.url);
const PORT = 4021;
const X402_ORG_FACILITATOR = "https://x402.org/facilitator";

if (existsSync(ENV_FILE)) {
  process.loadEnvFile(ENV_FILE);
}

function need(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`✗ ${name} is not set. Put it in examples/paid-api/.env.`);
    return process.exit(1);
  }
  return value;
}

function rayFacilitator(apiKey: string, url: string): HTTPFacilitatorClient {
  const headers = { Authorization: `Bearer ${apiKey}` };
  return new HTTPFacilitatorClient({
    url,
    createAuthHeaders: async () => ({ verify: headers, settle: headers, supported: headers }),
  });
}

const facilitator =
  process.env.FACILITATOR === "x402.org"
    ? new HTTPFacilitatorClient({ url: X402_ORG_FACILITATOR })
    : rayFacilitator(need("RAY_API_KEY"), process.env.FACILITATOR_URL ?? "http://localhost:8787");

const routes = {
  "GET /weather": {
    accepts: await accepts({
      walletId: need("WALLET_ID"),
      price: process.env.PRICE || "$0.01",
      env: "testnet",
      facilitator,
    }),
    description: "Today's weather",
    mimeType: "application/json",
  },
};

const server = new x402ResourceServer(facilitator)
  .register("eip155:*", new ExactEvmScheme())
  .register("stellar:*", new ExactStellarScheme());

const app = new Hono()
  .use(paymentMiddleware(routes, server))
  .get("/weather", (c) => c.json({ city: "Lisbon", forecast: "sunny", celsius: 18 }));

serve({ fetch: app.fetch, port: PORT }, ({ port }) => {
  console.log(`Paid API on http://localhost:${port}/weather`);
  for (const option of routes["GET /weather"].accepts) {
    console.log(`  ${option.network} pays ${option.payTo}`);
  }
});
