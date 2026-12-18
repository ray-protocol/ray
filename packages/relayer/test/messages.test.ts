import { panic } from "better-result";
import { describe, expect, it } from "vite-plus/test";
import { checkBurnToStellar, checkLegMessage, waitForAttestation } from "../src/index.ts";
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
