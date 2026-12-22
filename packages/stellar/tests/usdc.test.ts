import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createStellarUsdcReader } from "../usdc.ts";
import recorded from "./fixtures/usdc-balances.json" with { type: "json" };

const RPC_URL = "https://soroban-testnet.example";
const HOLDS_USDC = "CB2Q5YGE3MXXWHIFQQIDRXB4NNAWHAQSFPDXDVMMGHN6OQV4VONZ3SM7";
const NEVER_PAID = "CD4T2BQ4TBMGOWHY5D6VHRJP2VOZ5ZYYBPHZPHIS4FY55IRZRYOT23OL";

const answerFor = (key: string): Response =>
  Response.json(
    Object.entries(recorded.answers).find(([recordedKey]) => recordedKey === key)?.[1] ?? {},
  );

const requestedKey = (sent: unknown): string => {
  const body: unknown = JSON.parse(typeof sent === "string" ? sent : "{}");
  const keys =
    typeof body === "object" && body !== null && "params" in body ? body.params : undefined;
  return typeof keys === "object" && keys !== null && "keys" in keys && Array.isArray(keys.keys)
    ? String(keys.keys[0])
    : "";
};

const recordedRpc = () =>
  vi
    .spyOn(globalThis, "fetch")
    .mockImplementation((_input, init) => Promise.resolve(answerFor(requestedKey(init?.body))));

afterEach(() => {
  vi.restoreAllMocks();
});

describe("createStellarUsdcReader", () => {
  it("reads the USDC balance of a Stellar Receiving address in 7-decimal units", async () => {
    recordedRpc();

    const balance = await createStellarUsdcReader({ rpcUrl: RPC_URL }).balance(HOLDS_USDC);

    expect(balance.isOk() && balance.value).toBe(100_001n);
  });

  it("reads 0 for a Stellar Receiving address that USDC has never been paid to", async () => {
    recordedRpc();

    const balance = await createStellarUsdcReader({ rpcUrl: RPC_URL }).balance(NEVER_PAID);

    expect(balance.isOk() && balance.value).toBe(0n);
  });

  it("returns a StellarRpcError when Stellar RPC doesn't answer", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("fetch failed"));

    const balance = await createStellarUsdcReader({ rpcUrl: RPC_URL }).balance(HOLDS_USDC);

    expect(balance.isErr() && balance.error._tag).toBe("StellarRpcError");
  });

  it("returns a StellarRpcError for an RPC URL that Stellar's SDK refuses", async () => {
    const balance = await createStellarUsdcReader({ rpcUrl: "http://127.0.0.1:9/rpc" }).balance(
      HOLDS_USDC,
    );

    expect(balance.isErr() && balance.error._tag).toBe("StellarRpcError");
  });
});
