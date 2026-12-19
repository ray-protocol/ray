import { panic } from "better-result";
import { describe, expect, it } from "vite-plus/test";
import { waitForAttestation } from "../src/cctp/iris.ts";
import {
  checkBurnToStellar,
  checkLegMessage,
  matchLegMessages,
} from "../src/withdrawals/messages.ts";
import type { AttestedMessage, IrisDeps } from "../src/cctp/iris.ts";
import fixtures from "./fixtures/iris.json" with { type: "json" };

type Recorded = { readonly answers: ReadonlyArray<{ readonly body: unknown }> };

const attested = async ({ answers }: Recorded): Promise<AttestedMessage> => {
  const deps: IrisDeps = {
    fetch: () => Promise.resolve(Response.json(answers.at(-1)?.body)),
    sleep: () => Promise.resolve(),
    now: () => 0,
  };
  const [message] = (await waitForAttestation(deps, { sourceDomain: 0, txHash: "0x" })).unwrap();
  return message ?? panic("The recorded Iris answer holds no message");
};

describe("checkLegMessage", () => {
  it("refuses the day-1 message, which a G… account sent to SpikeReceiver", async () => {
    const result = checkLegMessage(await attested(fixtures.stellarMessage), 6);

    expect(result.isErr() && result.error).toMatchObject({
      _tag: "UnexpectedMessageError",
      nonce: "0x6eda3db1902cfe9dd57959e39a351f78c91aec2b9d96df199076eee71d840871",
    });
  });
});

describe("checkBurnToStellar", () => {
  it("accepts the day-1 burn from Base Sepolia to Stellar's CctpForwarder", async () => {
    const result = checkBurnToStellar(await attested(fixtures.baseBurn));

    expect(result.isOk()).toBe(true);
  });

  it("refuses a message that isn't a burn to Stellar", async () => {
    const result = checkBurnToStellar(await attested(fixtures.stellarMessage));

    expect(result.isErr() && result.error._tag).toBe("UnexpectedMessageError");
  });
});

const threeLegs = async (): Promise<ReadonlyArray<AttestedMessage>> => {
  const deps: IrisDeps = {
    fetch: () => Promise.resolve(Response.json(fixtures.threeLegs.answers.at(-1)?.body)),
    sleep: () => Promise.resolve(),
    now: () => 0,
  };
  return (await waitForAttestation(deps, { sourceDomain: 27, txHash: "", count: 3 })).unwrap();
};

describe("matchLegMessages", () => {
  it("gives each Leg the message RayRouter sent to its chain, whatever order Iris lists them in", async () => {
    const messages = await threeLegs();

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

  it("refuses an answer with no message for one of the Legs", async () => {
    const messages = await threeLegs();

    const matched = matchLegMessages(
      [{ domain: 6 }, { domain: 3 }],
      messages.filter(({ header }) => header.destinationDomain !== 3),
    );

    expect(matched.isErr() && matched.error).toMatchObject({
      _tag: "LegMessagesError",
      domain: 3,
    });
  });

  it("refuses a message to the Leg's chain that RayRouter didn't send", async () => {
    const spike = await attested(fixtures.stellarMessage);

    const matched = matchLegMessages([{ domain: 6 }], [spike]);

    expect(matched.isErr() && matched.error._tag).toBe("UnexpectedMessageError");
  });
});
