import { STELLAR_TESTNET } from "@rayprotocol/core/chains";
import { StellarRpcError } from "@rayprotocol/core/withdrawals";
import { receivingAddress, walletId } from "@rayprotocol/core/wallets";
import { Keypair } from "@stellar/stellar-sdk";
import type { PaymentRequirements } from "@x402/core/types";
import { createEd25519Signer } from "@x402/stellar";
import { ExactStellarScheme } from "@x402/stellar/exact/client";
import type { StellarLedger } from "@rayprotocol/core/payments";
import type { StellarSettlement } from "@rayprotocol/stellar/settlement";
import { Result, panic } from "better-result";
import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { issueApiKey } from "./api-keys.ts";
import { fakeStellarRpc } from "./fake-stellar-rpc.ts";
import {
  composeRay,
  evmSchemes,
  raySettlements,
  settlementsWith,
  stellarSettlementOf,
} from "../src/ray.ts";
import type { SettlementsFor } from "../src/ray.ts";
import { createApp } from "../src/routes.ts";

const OWNER = "GCKMTHJQTXYBOFF36LW7QZCFFQFSQLSWQZA4B4IE2CVDICNJYV2KTUDT";
const WALLET_1 = "CB2Q5YGE3MXXWHIFQQIDRXB4NNAWHAQSFPDXDVMMGHN6OQV4VONZ3SM7";
const WALLET_0 = receivingAddress(walletId(OWNER, 0), "stellar");
const WALLET_2 = receivingAddress(walletId(OWNER, 2), "stellar");
const BUYER = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 7));
const FIRST_DEPOSIT_RESOURCE_FEE_STROOPS = 41_785_625;
const SETTLED_LEDGER = 6_382_100;
const SETTLED_AT = 1_797_934_827;

const requirementsTo = (payTo: string): PaymentRequirements => ({
  scheme: "exact",
  network: "stellar:testnet",
  asset: STELLAR_TESTNET.usdc,
  amount: "10000",
  payTo,
  maxTimeoutSeconds: 300,
  extra: { areFeesSponsored: true },
});

type PaymentRow = {
  readonly chain: string;
  readonly receiving_address: string;
  readonly transaction_hash: string;
  readonly log_index: number;
  readonly sender: string;
  readonly amount: string;
  readonly block_number: number;
  readonly paid_at: number;
};

async function paymentsTo(receivingAddress: string): Promise<ReadonlyArray<PaymentRow>> {
  const { results } = await env.DB.prepare("SELECT * FROM payments WHERE receiving_address = ?")
    .bind(receivingAddress)
    .all<PaymentRow>();
  return results;
}

function withStellar(bindings: Env): StellarSettlement {
  const stellar = stellarSettlementOf(bindings);
  expect(stellar).toBeDefined();
  return stellar ?? panic("FACILITATOR_STELLAR_SECRET is set in vitest.config.ts");
}

afterEach(() => {
  vi.restoreAllMocks();
});

async function payOnStellar(settlements: SettlementsFor, payTo: string = WALLET_1) {
  const requirements = requirementsTo(payTo);
  const rpc = fakeStellarRpc({
    url: env.STELLAR_TESTNET_RPC_URL,
    usdc: STELLAR_TESTNET.usdc,
    usdcAsset: `USDC:${STELLAR_TESTNET.usdcIssuer}`,
    latestLedger: SETTLED_LEDGER - 1,
    settledLedger: SETTLED_LEDGER,
    settledAt: SETTLED_AT,
    minResourceFee: FIRST_DEPOSIT_RESOURCE_FEE_STROOPS,
  });
  vi.spyOn(globalThis, "fetch").mockImplementation(rpc.fetch);
  const app = createApp(composeRay(settlements));
  const apiKey = await issueApiKey(OWNER);
  const { payload } = await new ExactStellarScheme(
    createEd25519Signer(BUYER.secret(), "stellar:testnet"),
    { url: env.STELLAR_TESTNET_RPC_URL },
  ).createPaymentPayload(2, requirements);
  const body = JSON.stringify({
    x402Version: 2,
    paymentPayload: { x402Version: 2, accepted: requirements, payload },
    paymentRequirements: requirements,
  });
  const post = async (path: "/verify" | "/settle") =>
    (
      await app.request(
        path,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
          body,
        },
        env,
      )
    ).json();
  return { post, sent: rpc.sent };
}

describe("a Buyer's first payment to the Owner's Stellar Receiving address", () => {
  it("verifies, settles with the Facilitator paying the fee, and adds the payment once", async () => {
    vi.spyOn(Date, "now").mockReturnValue(Date.now());
    expect(receivingAddress(walletId(OWNER, 1), "stellar")).toBe(WALLET_1);
    const { post, sent } = await payOnStellar(raySettlements);

    const verified = await post("/verify");
    const settled = await post("/settle");
    const settledAgain = await post("/settle");

    expect(verified).toEqual({ isValid: true, payer: BUYER.publicKey() });
    const [transaction] = sent();
    expect(transaction).toMatch(/^[0-9a-f]{64}$/);
    const answer = {
      success: true,
      transaction,
      network: "stellar:testnet",
      payer: BUYER.publicKey(),
    };
    expect(settled).toEqual(answer);
    expect(settledAgain).toEqual(answer);
    expect(await paymentsTo(WALLET_1)).toEqual([
      {
        chain: "stellar-testnet",
        receiving_address: WALLET_1,
        transaction_hash: transaction,
        log_index: 0,
        sender: BUYER.publicKey(),
        amount: "10000",
        block_number: SETTLED_LEDGER,
        paid_at: SETTLED_AT * 1000,
      },
    ]);
  });

  it("adds the payment when the first read of its ledger fails", async () => {
    const reads = vi
      .fn<StellarLedger["landed"]>()
      .mockResolvedValueOnce(
        Result.err(
          new StellarRpcError({ operation: "getTransaction", message: "down", cause: 503 }),
        ),
      )
      .mockResolvedValue(Result.ok({ ledger: SETTLED_LEDGER, paidAt: SETTLED_AT * 1000 }));
    const flakyLedger = settlementsWith(evmSchemes, (bindings) => ({
      ...withStellar(bindings),
      ledger: { landed: reads },
    }));
    const { post, sent } = await payOnStellar(flakyLedger, WALLET_0);

    await post("/settle");

    expect(await paymentsTo(WALLET_0)).toEqual([
      expect.objectContaining({ transaction_hash: sent()[0], block_number: SETTLED_LEDGER }),
    ]);
  });

  it("still answers that the payment settled when Ray can't read its ledger, and logs the payment to add", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const unreadLedger = settlementsWith(evmSchemes, (bindings) => ({
      ...withStellar(bindings),
      ledger: {
        landed: () =>
          Promise.resolve(
            Result.err(
              new StellarRpcError({ operation: "getTransaction", message: "down", cause: 503 }),
            ),
          ),
      },
    }));
    const { post, sent } = await payOnStellar(unreadLedger, WALLET_2);

    const settled = await post("/settle");

    const [transaction] = sent();
    expect(settled).toEqual({
      success: true,
      transaction,
      network: "stellar:testnet",
      payer: BUYER.publicKey(),
    });
    expect(await paymentsTo(WALLET_2)).toEqual([]);
    expect(logged).toHaveBeenCalledWith(
      JSON.stringify({
        event: "payment_not_recorded",
        chain: "stellar-testnet",
        transactionHash: transaction,
        receivingAddress: WALLET_2,
        sender: BUYER.publicKey(),
        amount: "10000",
        reason: "down",
      }),
    );
  });
});

describe("a Facilitator deployed without FACILITATOR_STELLAR_SECRET", () => {
  it("keeps settling on the EVM chains and leaves Stellar testnet out of /supported", async () => {
    const app = createApp(composeRay(raySettlements));
    const apiKey = await issueApiKey(OWNER);

    const response = await app.request(
      "/supported",
      { headers: { Authorization: `Bearer ${apiKey}` } },
      { ...env, FACILITATOR_STELLAR_SECRET: "" },
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      kinds: [
        { x402Version: 2, scheme: "exact", network: "eip155:84532" },
        { x402Version: 2, scheme: "exact", network: "eip155:421614" },
        { x402Version: 2, scheme: "exact", network: "eip155:5042002" },
      ],
      extensions: [],
      signers: { "eip155:*": ["0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266"] },
    });
  });
});
