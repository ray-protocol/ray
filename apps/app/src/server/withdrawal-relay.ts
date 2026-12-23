import { DurableObject } from "cloudflare:workers";
import { liveRelayer } from "./relayer.ts";

const DATABASE_RETRY_MS = 30_000;

export class WithdrawalRelay extends DurableObject<Env> {
  async start(id: string): Promise<void> {
    await this.ctx.storage.put("id", id);
    if ((await this.ctx.storage.getAlarm()) === null) {
      await this.ctx.storage.setAlarm(Date.now());
    }
  }

  async alarm(): Promise<void> {
    const id: unknown = await this.ctx.storage.get("id");
    if (typeof id !== "string") {
      return;
    }
    const advanced = await liveRelayer(this.env).advance(id);
    if (advanced.isErr()) {
      console.error(advanced.error);
      if (advanced.error._tag === "DatabaseError") {
        await this.ctx.storage.setAlarm(Date.now() + DATABASE_RETRY_MS);
      }
      return;
    }
    if (advanced.value.retryAfterMs !== undefined) {
      await this.ctx.storage.setAlarm(Date.now() + advanced.value.retryAfterMs);
    }
  }
}
