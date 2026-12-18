import { receivingAddress, walletId } from "@rayprotocol/x402";
import type { DeepReadonly, PaymentPayload, PaymentRequirements } from "@x402/core/types";
import { env, exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";

const SPIKE_OWNER = "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP";
const SPIKE_WALLETS = [
  "0xe807138d58d3fdD0fF9Fab6bcf0751bB291878FB",
  "0x62961eDcB906CF3c112F97EBb91113A7D00583DD",
  "0xE2E3C4e8fF30927949e4beED6b383B17F7619c80",
] as const;
const OTHER_OWNERS_WALLET_0 = "0x630F2AF7F352a7Ac039735c1e0c0CD8d23f8094D";
const FACILITATOR_ADDRESS = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
const BASE_SEPOLIA_USDC = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";

const url = (path: string) => `https://facilitator.test${path}`;

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

async function issueApiKey(owner: string): Promise<string> {
  const response = await exports.default.fetch(url(`/owners/${owner}/api-keys`), {
    method: "POST",
    headers: bearer(env.SEED_TOKEN),
  });
  expect(response.status).toBe(201);
  const { apiKey } = await response.json<{ apiKey: string }>();
  return apiKey;
}

const requirements = (
  overrides: DeepReadonly<Partial<PaymentRequirements>>,
): PaymentRequirements => ({
  scheme: "exact",
  network: "eip155:84532",
  asset: BASE_SEPOLIA_USDC,
  amount: "10000",
  payTo: SPIKE_WALLETS[0],
  maxTimeoutSeconds: 300,
  extra: { name: "USDC", version: "2" },
  ...overrides,
});

const payment = (accepted: DeepReadonly<PaymentRequirements>): PaymentPayload => ({
  x402Version: 2,
  accepted,
  payload: {
    signature: "0x",
    authorization: {
      from: "0x0000000000000000000000000000000000000002",
      to: accepted.payTo,
      value: accepted.amount,
      validAfter: "0",
      validBefore: "9999999999",
      nonce: `0x${"00".repeat(32)}`,
    },
  },
});

function post(
  path: "/verify" | "/settle",
  apiKey: string,
  accepted: DeepReadonly<PaymentRequirements>,
) {
  return exports.default.fetch(url(path), {
    method: "POST",
    headers: { ...bearer(apiKey), "Content-Type": "application/json" },
    body: JSON.stringify({
      x402Version: 2,
      paymentPayload: payment(accepted),
      paymentRequirements: accepted,
    }),
  });
}

describe("health", () => {
  it("answers without an API key", async () => {
    const response = await exports.default.fetch(url("/health"));

    expect(response.status).toBe(200);
  });
});

describe("API keys", () => {
  it.for([
    ["/supported", "GET"],
    ["/verify", "POST"],
    ["/settle", "POST"],
  ] as const)("answers 401 to %s without a key", async ([path, method]) => {
    const response = await exports.default.fetch(url(path), { method });

    expect(response.status).toBe(401);
  });

  it.for([
    "ray_sk_GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
    "ray_sk_not-a-key",
    "sk_live_from_somewhere_else",
  ])("answers 401 to the unknown key %s", async (apiKey) => {
    await issueApiKey(SPIKE_OWNER);

    const response = await exports.default.fetch(url("/supported"), { headers: bearer(apiKey) });

    expect(response.status).toBe(401);
  });

  it("answers 401 to a seed request without the seed token", async () => {
    const response = await exports.default.fetch(url(`/owners/${SPIKE_OWNER}/api-keys`), {
      method: "POST",
      headers: bearer("not-the-seed-token"),
    });

    expect(response.status).toBe(401);
  });

  it("issues a key that lists the exact scheme on the three Ray testnets", async () => {
    const apiKey = await issueApiKey(SPIKE_OWNER);

    const response = await exports.default.fetch(url("/supported"), { headers: bearer(apiKey) });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      kinds: [
        { x402Version: 2, scheme: "exact", network: "eip155:84532" },
        { x402Version: 2, scheme: "exact", network: "eip155:421614" },
        { x402Version: 2, scheme: "exact", network: "eip155:5042002" },
      ],
      extensions: [],
      signers: { "eip155:*": [FACILITATOR_ADDRESS] },
    });
  });

  it("issues a different key each time", async () => {
    expect(await issueApiKey(SPIKE_OWNER)).not.toBe(await issueApiKey(SPIKE_OWNER));
  });

  it("rejects a seed request for an Owner that isn't a G… address", async () => {
    const response = await exports.default.fetch(
      url("/owners/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA/api-keys"),
      { method: "POST", headers: bearer(env.SEED_TOKEN) },
    );

    expect(response.status).toBe(400);
  });
});

describe("/verify", () => {
  it.for(SPIKE_WALLETS)(
    "passes Receiving address %s of the key's Owner on to the stock EVM checks",
    async (payTo) => {
      const apiKey = await issueApiKey(SPIKE_OWNER);

      const response = await post("/verify", apiKey, requirements({ payTo }));

      expect(response.status).toBe(200);
      const answer = await response.json<{ isValid: boolean; invalidReason: string }>();
      expect(answer.isValid).toBe(false);
      expect(answer.invalidReason).toMatch(/^invalid_exact_evm_/);
      expect(answer.invalidReason).not.toBe("invalid_exact_evm_payload_recipient_mismatch");
    },
  );
});

describe.for([
  ["/verify", (reason: string) => ({ isValid: false, invalidReason: reason })],
  ["/settle", (reason: string) => ({ success: false, errorReason: reason, transaction: "" })],
] as const)("%s", ([path, rejection]) => {
  it.for([
    ["number 3 of the key's Owner", receivingAddress(walletId(SPIKE_OWNER, 3))],
    ["another Owner's Receiving address", OTHER_OWNERS_WALLET_0],
    ["an address that isn't a Receiving address", FACILITATOR_ADDRESS],
  ])("rejects a payTo that is %s", async ([, payTo]) => {
    const apiKey = await issueApiKey(SPIKE_OWNER);

    const response = await post(path, apiKey, requirements({ payTo }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject(
      rejection("invalid_exact_evm_payload_recipient_mismatch"),
    );
  });

  it.for([
    ["Base mainnet", { network: "eip155:8453" }, "invalid_network"],
    ["Solana devnet", { network: "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1" }, "invalid_network"],
    [
      "an asset that isn't USDC",
      { asset: "0x4200000000000000000000000000000000000006" },
      "invalid_payment_requirements",
    ],
    [
      "Arbitrum Sepolia's USDC on Base Sepolia",
      { asset: "0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d" },
      "invalid_payment_requirements",
    ],
    ["the upto scheme", { scheme: "upto" }, "unsupported_scheme"],
  ] as const)("rejects %s", async ([, overrides, reason]) => {
    const apiKey = await issueApiKey(SPIKE_OWNER);

    const response = await post(path, apiKey, requirements(overrides));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject(rejection(reason));
  });

  it("answers 400 to a body that isn't a payment", async () => {
    const apiKey = await issueApiKey(SPIKE_OWNER);

    const response = await exports.default.fetch(url(path), {
      method: "POST",
      headers: { ...bearer(apiKey), "Content-Type": "application/json" },
      body: JSON.stringify({ x402Version: 2, paymentPayload: {} }),
    });

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject(rejection("invalid_payload"));
  });
});
