import { receivingAddress, stellarReceivingAddress, walletId } from "@rayprotocol/core/wallets";
import type { DeepReadonly, PaymentPayload, PaymentRequirements } from "@x402/core/types";
import { Keypair } from "@stellar/stellar-base";
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import { issueApiKey, newApiKey, revokeApiKey } from "./api-keys.ts";

const SPIKE_OWNER = "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP";
const SPIKE_WALLETS = [
  "0xe807138d58d3fdD0fF9Fab6bcf0751bB291878FB",
  "0x62961eDcB906CF3c112F97EBb91113A7D00583DD",
  "0xE2E3C4e8fF30927949e4beED6b383B17F7619c80",
] as const;
const SPIKE_STELLAR_WALLETS = [
  "CD4T2BQ4TBMGOWHY5D6VHRJP2VOZ5ZYYBPHZPHIS4FY55IRZRYOT23OL",
  "CAPEEBVP4S37B2IBMKAQKK2ZDW4J3VAJY65MVCZFTSPC645QQTKW6A5T",
  "CC26V6TJ73D453O4J3Y7KAO5CQ33FIJIJRNRA3VHU4JUYYKICPCPY6JJ",
] as const;
const OTHER_OWNERS_WALLET_0 = "0x630F2AF7F352a7Ac039735c1e0c0CD8d23f8094D";
const OTHER_OWNERS_STELLAR_WALLET_0 = "CA6NNOTVS33EXG4NBVNFOB7Y32B4I5TYLAIBYMIYBXUAWVEDWMDVAR63";
const FACILITATOR_ADDRESS = "0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266";
const FACILITATOR_STELLAR_ACCOUNT = "GCPYPLQM4NFENYCDYR7KSZNWXRKZO6WSCRGKHNEAWBNDB422NSU2SREH";
const BASE_SEPOLIA_USDC = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";
const STELLAR_USDC = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
const STELLAR_XLM = "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQVU2HHGCYSC";

const url = (path: string) => `https://facilitator.test${path}`;

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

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

const stellarRequirements = (
  overrides: DeepReadonly<Partial<PaymentRequirements>>,
): PaymentRequirements => ({
  scheme: "exact",
  network: "stellar:testnet",
  asset: STELLAR_USDC,
  amount: "10000",
  payTo: SPIKE_STELLAR_WALLETS[0],
  maxTimeoutSeconds: 300,
  extra: { areFeesSponsored: true },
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

  it("lists the exact scheme on the three EVM testnets and Stellar testnet for a known key", async () => {
    const apiKey = await issueApiKey(SPIKE_OWNER);

    const response = await exports.default.fetch(url("/supported"), { headers: bearer(apiKey) });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      kinds: [
        { x402Version: 2, scheme: "exact", network: "eip155:84532" },
        { x402Version: 2, scheme: "exact", network: "eip155:421614" },
        { x402Version: 2, scheme: "exact", network: "eip155:5042002" },
        {
          x402Version: 2,
          scheme: "exact",
          network: "stellar:testnet",
          extra: { areFeesSponsored: true },
        },
      ],
      extensions: [],
      signers: {
        "eip155:*": [FACILITATOR_ADDRESS],
        "stellar:*": [FACILITATOR_STELLAR_ACCOUNT],
      },
    });
  });

  it("answers 401 once the Owner revokes the key", async () => {
    const owner = Keypair.random().publicKey();
    const { id, apiKey } = await newApiKey(owner);
    const before = await exports.default.fetch(url("/supported"), { headers: bearer(apiKey) });

    await revokeApiKey(owner, id);

    const after = await exports.default.fetch(url("/supported"), { headers: bearer(apiKey) });
    expect(before.status).toBe(200);
    expect(after.status).toBe(401);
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
    ["number 3 of the key's Owner", stellarReceivingAddress(walletId(SPIKE_OWNER, 3))],
    ["another Owner's Stellar Receiving address", OTHER_OWNERS_STELLAR_WALLET_0],
    ["the Facilitator's own Stellar account", FACILITATOR_STELLAR_ACCOUNT],
    ["the key Owner's EVM Receiving address", SPIKE_WALLETS[0]],
  ])("rejects a Stellar payTo that is %s", async ([, payTo]) => {
    const apiKey = await issueApiKey(SPIKE_OWNER);

    const response = await post(path, apiKey, stellarRequirements({ payTo }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject(
      rejection("invalid_exact_stellar_payload_wrong_recipient"),
    );
  });

  it("rejects XLM on Stellar testnet", async () => {
    const apiKey = await issueApiKey(SPIKE_OWNER);

    const response = await post(path, apiKey, stellarRequirements({ asset: STELLAR_XLM }));

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject(rejection("invalid_payment_requirements"));
  });

  it.for([
    ["Base mainnet", { network: "eip155:8453" }, "invalid_network"],
    ["Stellar mainnet", { network: "stellar:pubnet" }, "invalid_network"],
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
