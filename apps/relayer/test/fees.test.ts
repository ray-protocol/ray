import { describe, expect, it } from "vite-plus/test";
import { fastTransferFeeBps, maxFeeFor } from "../src/cctp/fees.ts";

const BASE_SEPOLIA_TO_STELLAR = [
  { finalityThreshold: 1000, minimumFee: 1.3 },
  { finalityThreshold: 2000, minimumFee: 0 },
];

const answer = (body: unknown) => () => Promise.resolve(Response.json(body));

describe("maxFeeFor", () => {
  it("allows 20% over the 130 subunits Iris charged for 1 USDC at 1.3 bps on day 1", () => {
    expect(maxFeeFor(1_000_000n, 1.3)).toBe(156n);
  });

  it("rounds a fraction of a subunit up", () => {
    expect(maxFeeFor(1_000_001n, 1.3)).toBe(158n);
  });

  it("is zero when the transfer is free", () => {
    expect(maxFeeFor(5_000_000n, 0)).toBe(0n);
  });
});

describe("fastTransferFeeBps", () => {
  it("reads the Fast Transfer tier from Iris", async () => {
    const result = await fastTransferFeeBps(answer(BASE_SEPOLIA_TO_STELLAR), 6, 27);

    expect(result.isOk() && result.value).toBe(1.3);
  });

  it("fails when Iris lists no Fast Transfer tier", async () => {
    const result = await fastTransferFeeBps(answer([BASE_SEPOLIA_TO_STELLAR[1]]), 6, 27);

    expect(result.isErr() && result.error).toMatchObject({
      _tag: "NoFastTransferTierError",
      sourceDomain: 6,
      destinationDomain: 27,
    });
  });
});
