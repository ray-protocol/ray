import { panic } from "better-result";
import { describe, expect, it } from "vite-plus/test";
import { concat, numberToHex, slice } from "viem";
import {
  checkBurnToStellar,
  checkLegMessage,
  matchLegMessages,
  parseCctpMessage,
  waitForAttestation,
} from "../src/index.ts";
import type { AttestedMessage, IrisDeps } from "../src/index.ts";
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

const toDomain = async (domain: number): Promise<AttestedMessage> => {
  const { message, attestation } = await attested(fixtures.rayRouterLeg);
  const moved = concat([
    slice(message, 0, 8),
    numberToHex(domain, { size: 4 }),
    slice(message, 12),
  ]);
  return { message: moved, attestation, header: parseCctpMessage(moved).unwrap() };
};

describe("matchLegMessages", () => {
  it("gives each Leg the message RayRouter sent to its chain, whatever order Iris lists them in", async () => {
    const [arc, base, arbitrum] = await Promise.all([toDomain(26), toDomain(6), toDomain(3)]);

    const matched = matchLegMessages(
      [{ domain: 6 }, { domain: 3 }, { domain: 26 }],
      [arc, base, arbitrum],
    );

    expect(matched.isOk() && matched.value.map(({ header }) => header.destinationDomain)).toEqual([
      6, 3, 26,
    ]);
  });

  it("refuses an answer with no message for one of the Legs", async () => {
    const base = await toDomain(6);

    const matched = matchLegMessages([{ domain: 6 }, { domain: 3 }], [base]);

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
