import { panic } from "better-result";
import { describe, expect, it } from "vite-plus/test";
import { checkBurnToStellar, checkLegMessage, matchLegMessages } from "../withdrawals.ts";
import { attestedIn } from "./attested.ts";

const first = (messages: ReturnType<typeof attestedIn>) =>
  messages[0] ?? panic("The recorded Iris answer holds no message");

describe("checkLegMessage", () => {
  it("refuses the day-1 message, which a G… account sent to SpikeReceiver", () => {
    const result = checkLegMessage(first(attestedIn("stellarMessage")), 6);

    expect(result.isErr() && result.error).toMatchObject({
      _tag: "UnexpectedMessageError",
      nonce: "0x6eda3db1902cfe9dd57959e39a351f78c91aec2b9d96df199076eee71d840871",
    });
  });
});

describe("checkBurnToStellar", () => {
  it("accepts the day-1 burn from Base Sepolia to Stellar's CctpForwarder", () => {
    const result = checkBurnToStellar(first(attestedIn("baseBurn")));

    expect(result.isOk()).toBe(true);
  });

  it("refuses a message that isn't a burn to Stellar", () => {
    const result = checkBurnToStellar(first(attestedIn("stellarMessage")));

    expect(result.isErr() && result.error._tag).toBe("UnexpectedMessageError");
  });
});

describe("matchLegMessages", () => {
  it("gives each Leg the message RayRouter sent to its chain, whatever order Iris lists them in", () => {
    const messages = attestedIn("threeLegs");

    const matched = matchLegMessages(
      [{ domain: 26 }, { domain: 6 }, { domain: 3 }],
      messages.toReversed(),
    );

    expect(matched.isOk() && matched.value.map(({ header }) => header.nonce)).toEqual([
      "0x52bfb955a33ba8a8a4018209fca749e32cc0707d6b96cd2f46b0d55c51c79304",
      "0x3a8fa3836bf44bc9989eb7287849d9b259353c7b01d2dc4c407a52908ed764aa",
      "0x1b31049442c20b5d44ec881ef671d06d34eec2b6e5f8dc833cc0bc034123e2d4",
    ]);
  });

  it("refuses an answer with no message for one of the Legs", () => {
    const messages = attestedIn("threeLegs");

    const matched = matchLegMessages(
      [{ domain: 6 }, { domain: 3 }],
      messages.filter(({ header }) => header.destinationDomain !== 3),
    );

    expect(matched.isErr() && matched.error).toMatchObject({
      _tag: "LegMessagesError",
      domain: 3,
    });
  });

  it("refuses a message to the Leg's chain that RayRouter didn't send", () => {
    const matched = matchLegMessages([{ domain: 6 }], attestedIn("stellarMessage"));

    expect(matched.isErr() && matched.error._tag).toBe("UnexpectedMessageError");
  });
});
