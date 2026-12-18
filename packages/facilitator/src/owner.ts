import { DurableObject } from "cloudflare:workers";

export class Owner extends DurableObject<Env> {
  addApiKey(hash: string): void {
    this.ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS api_keys (hash TEXT PRIMARY KEY)");
    this.ctx.storage.sql.exec("INSERT INTO api_keys (hash) VALUES (?)", hash);
  }

  hasApiKey(hash: string): boolean {
    const sql = this.ctx.storage.sql;
    return (
      sql.exec("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'api_keys'").toArray()
        .length > 0 &&
      sql.exec("SELECT 1 FROM api_keys WHERE hash = ? LIMIT 1", hash).toArray().length > 0
    );
  }
}
