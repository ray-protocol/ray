import { describe, expect, it } from "vite-plus/test";
import { maxFeeFor, parseCctpMessage } from "../cctp.ts";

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

describe("parseCctpMessage", () => {
  it("refuses a message shorter than the 148-byte header", () => {
    const result = parseCctpMessage(`0x${"00".repeat(147)}`);

    expect(result.isErr() && result.error).toMatchObject({
      _tag: "MalformedCctpMessageError",
    });
  });
});
