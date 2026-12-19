import { runDurableObjectAlarm } from "cloudflare:test";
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
});
