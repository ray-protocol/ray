import { DurableObject } from "cloudflare:workers";
import type { RelayerFor } from "./relayer.ts";

const DATABASE_RETRY_MS = 30_000;

export function withdrawalRelay(relayerFor: RelayerFor) {
  return class WithdrawalRelay extends DurableObject<Env> {
    async start(id: string): Promise<void> {
      await this.ctx.storage.put("id", id);
      if ((await this.ctx.storage.getAlarm()) === null) {
        await this.ctx.storage.setAlarm(Date.now());
      }
    }

    async alarm(): Promise<void> {
      const id = await this.ctx.storage.get<string>("id");
      if (id === undefined) {
        return;
      }
      const advanced = await relayerFor(this.env).advance(id);
      if (advanced.isOk()) {
        if (advanced.value.retryAfterMs !== undefined) {
          await this.ctx.storage.setAlarm(Date.now() + advanced.value.retryAfterMs);
        }
        return;
      }
      console.error(advanced.error);
      if (advanced.error._tag === "DatabaseError") {
        await this.ctx.storage.setAlarm(Date.now() + DATABASE_RETRY_MS);
      }
    }
  };
}
