import { readFileSync, readdirSync } from "node:fs";
import { LOCAL_DATABASE_ID, localStateDir, migrationsDir } from "@rayprotocol/db/migrations";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";

const miniflare = new Miniflare(
  convertV4MiniflareOptions({
    resourcePersistencePath: `${localStateDir}/v3`,
    modules: true,
    script: "export default {}",
    d1Databases: { DB: LOCAL_DATABASE_ID },
  }),
);
const db = await miniflare.getD1Database("DB");
await db.exec(
  "CREATE TABLE IF NOT EXISTS d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL)",
);
const applied = new Set(
  (await db.prepare("SELECT name FROM d1_migrations").all<{ name: string }>()).results.map(
    ({ name }) => name,
  ),
);
const pending = readdirSync(migrationsDir)
  .filter((file) => file.endsWith(".sql") && !applied.has(file))
  .toSorted();
for (const file of pending) {
  const statements = readFileSync(`${migrationsDir}/${file}`, "utf8")
    .split("--> statement-breakpoint")
    .map((statement) => statement.trim())
    .filter((statement) => statement.length > 0);
  await db.batch([
    ...statements.map((statement) => db.prepare(statement)),
    db.prepare("INSERT INTO d1_migrations (name) VALUES (?)").bind(file),
  ]);
  console.log(`Applied ${file}`);
}
console.log(
  pending.length === 0
    ? "The local database is up to date"
    : `Applied ${pending.length} migrations`,
);
await miniflare.dispose();
