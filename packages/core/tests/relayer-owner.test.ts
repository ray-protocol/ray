import { describe, expect, it } from "vite-plus/test";
import { OTHER_G, OWNER, relayerWorld } from "./relayer-world.ts";

describe("submitting for the session's Owner", () => {
  it("starts the Withdrawal when the transaction is the session Owner's", async () => {
    const { relayer, quotedAndSigned } = relayerWorld();

    const view = (await relayer.submitFor(OWNER, await quotedAndSigned())).unwrap();

    expect(view).toMatchObject({ id: "bumped-1", owner: OWNER, status: "In progress" });
  });

  it("refuses another Owner's transaction, names its Owner, and saves nothing", async () => {
    const { relayer, quotedAndSigned, sent } = relayerWorld();

    const submitted = await relayer.submitFor(OTHER_G, await quotedAndSigned());

    expect(submitted.isErr() && submitted.error).toMatchObject({
      _tag: "OtherOwnerError",
      owner: OWNER,
      sessionOwner: OTHER_G,
      message: `This transaction is for another Owner. Sign in as ${OWNER} to send it.`,
    });
    expect(sent()).toEqual([]);
    expect((await relayer.history(OWNER, 0)).unwrap()).toEqual([]);
  });
});

describe("the status for the session's Owner", () => {
  it("shows the session Owner's Withdrawal", async () => {
    const { relayer, submitOne } = relayerWorld();
    const submitted = await submitOne();

    const view = (await relayer.statusFor(OWNER, submitted.id)).unwrap();

    expect(view).toEqual(submitted);
  });

  it("answers not found for another Owner's Withdrawal", async () => {
    const { relayer, submitOne } = relayerWorld();
    const submitted = await submitOne();

    const status = await relayer.statusFor(OTHER_G, submitted.id);

    expect(status.isErr() && status.error).toMatchObject({
      _tag: "WithdrawalNotFoundError",
      id: submitted.id,
    });
  });

  it("answers not found for a Withdrawal Ray doesn't have", async () => {
    const { relayer } = relayerWorld();

    const status = await relayer.statusFor(OWNER, "bumped-404");

    expect(status.isErr() && status.error._tag).toBe("WithdrawalNotFoundError");
  });
});
