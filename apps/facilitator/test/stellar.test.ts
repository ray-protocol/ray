import { STELLAR_TESTNET } from "@rayprotocol/core/chains";
import { StellarRpcError } from "@rayprotocol/core/withdrawals";
import { stellarReceivingAddress, walletId } from "@rayprotocol/core/wallets";
import { Keypair } from "@stellar/stellar-sdk";
import type { PaymentRequirements } from "@x402/core/types";
import { createEd25519Signer } from "@x402/stellar";
import { ExactStellarScheme } from "@x402/stellar/exact/client";
import { Result } from "better-result";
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
const BUYER = Keypair.fromRawEd25519Seed(Buffer.alloc(32, 7));
const FIRST_DEPOSIT_RESOURCE_FEE_STROOPS = 41_785_625;
const SETTLED_LEDGER = 6_382_100;
const SETTLED_AT = 1_797_934_827;

const requirements: PaymentRequirements = {
  scheme: "exact",
  network: "stellar:testnet",
  asset: STELLAR_TESTNET.usdc,
  amount: "10000",
  payTo: WALLET_1,
  maxTimeoutSeconds: 300,
  extra: { areFeesSponsored: true },
};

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

afterEach(() => {
  vi.restoreAllMocks();
});

async function payOnStellar(settlements: SettlementsFor) {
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
    expect(stellarReceivingAddress(walletId(OWNER, 1))).toBe(WALLET_1);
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

  it("still answers that the payment settled when Ray can't read its ledger", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const unreadLedger = settlementsWith(evmSchemes, (bindings) => ({
      ...stellarSettlementOf(bindings),
      ledger: {
        landed: () =>
          Promise.resolve(
            Result.err(
              new StellarRpcError({ operation: "getTransaction", message: "down", cause: 503 }),
            ),
          ),
      },
    }));
    const { post, sent } = await payOnStellar(unreadLedger);

    const settled = await post("/settle");

    expect(settled).toEqual({
      success: true,
      transaction: sent()[0],
      network: "stellar:testnet",
      payer: BUYER.publicKey(),
    });
  });
});
