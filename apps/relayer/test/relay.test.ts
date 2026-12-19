import { runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";

describe("the Durable Object that carries a Withdrawal", () => {
  it("runs its alarm when started, and stops when Ray has no such Withdrawal", async () => {
    const stub = exports.WithdrawalRelay.getByName("unknown");

    await stub.start("unknown");
    const ran = await runDurableObjectAlarm(stub);
    const again = await runDurableObjectAlarm(stub);

    expect(ran).toBe(true);
    expect(again).toBe(false);
  });

  it("keeps the time of a retry that is already waiting when the same Withdrawal is started again", async () => {
    const stub = exports.WithdrawalRelay.getByName("waiting");
    await runInDurableObject(stub, async (_, state) => {
      await state.storage.setAlarm(9_000_000_000_000);
    });

    await stub.start("waiting");

    const alarm = await runInDurableObject(stub, (_, state) => state.storage.getAlarm());
    expect(alarm).toBe(9_000_000_000_000);
  });
});
