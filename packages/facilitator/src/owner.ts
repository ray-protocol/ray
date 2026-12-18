import { DurableObject } from "cloudflare:workers";

export class Owner extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(() => {
      ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS api_keys (hash TEXT PRIMARY KEY)");
      return Promise.resolve();
    });
  }

  addApiKey(hash: string): void {
    this.ctx.storage.sql.exec("INSERT INTO api_keys (hash) VALUES (?)", hash);
  }

  hasApiKey(hash: string): boolean {
    return (
      this.ctx.storage.sql.exec("SELECT 1 FROM api_keys WHERE hash = ? LIMIT 1", hash).toArray()
        .length > 0
    );
  }
}
