import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { withdrawalBody } from "../src/withdrawal.ts";

const SPIKE_OWNER = "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP";
const SPIKE_BODY =
  "0x0123e0d3e49abc9e50a159789eb253b762df8e9800f0a011f9dd40c2aec2e111c00000000000000000000000000000000000000000000000000000000000000000000f4240000000000000000000000000000000000000000000000000000000000000009c4741523642553745544b364a345546424c46344a354d53545735524e374455594144594b4145505a3356414d464c57433445493441335050";

describe("withdrawalBody", () => {
  it("encodes the body that Circle carried to Base Sepolia in the day-1 spike", () => {
    assert.equal(
      withdrawalBody({ owner: SPIKE_OWNER, index: 0, amount: 1_000_000n, maxFee: 156n, recipient: SPIKE_OWNER }),
      SPIKE_BODY,
    );
  });

  it("rejects an Owner that isn't a G… address", () => {
    assert.throws(
      () =>
        withdrawalBody({
          owner: "CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ",
          index: 0,
          amount: 1n,
          maxFee: 0n,
          recipient: SPIKE_OWNER,
        }),
      TypeError,
    );
  });

  it("rejects a recipient that isn't a G…, C… or M… address", () => {
    for (const recipient of [
      "",
      "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PQ",
      "0xC497849EE20A6820e7d202F316ee97336853782F",
    ]) {
      assert.throws(
        () => withdrawalBody({ owner: SPIKE_OWNER, index: 0, amount: 1n, maxFee: 0n, recipient }),
        TypeError,
        recipient,
      );
    }
  });

  it("rejects numbers that don't fit their fields", () => {
    for (const [field, value] of [
      ["index", -1],
      ["index", 2 ** 32],
      ["amount", -1n],
      ["amount", 2n ** 256n],
      ["maxFee", 2n ** 256n],
    ] as const) {
      assert.throws(
        () =>
          withdrawalBody({ owner: SPIKE_OWNER, index: 0, amount: 1n, maxFee: 0n, recipient: SPIKE_OWNER, [field]: value }),
        RangeError,
        `${field} ${value}`,
      );
    }
  });
});
