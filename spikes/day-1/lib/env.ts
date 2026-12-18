// .env and results helpers. Secrets stay in .env (gitignored) and are never printed.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ENV_FILE = join(ROOT, ".env");

/** Upserts KEY='value' in .env, the same format the wizard writes, and sets process.env. */
export function saveEnv(key: string, value: string) {
  const lines = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, "utf8").split("\n") : [];
  const kept = lines.filter((l) => l && !l.startsWith(`${key}=`));
  kept.push(`${key}='${value.replaceAll("'", "'\\''")}'`);
  writeFileSync(ENV_FILE, kept.join("\n") + "\n", { mode: 0o600 });
  process.env[key] = value;
}

export function need(key: string): string {
  const v = process.env[key];
  if (!v) throw new Error(`${key} is not set. Run ./wizard.sh first.`);
  return v;
}

/** Writes a results file next to the scripts. These hold only public data (hashes, addresses). */
export function saveResult(name: string, data: unknown) {
  const file = join(ROOT, "results", `${name}.json`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2) + "\n");
  console.log(`saved results/${name}.json`);
}

export function loadResult<T>(name: string): T | null {
  const file = join(ROOT, "results", `${name}.json`);
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : null;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
