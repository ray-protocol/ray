import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

export const ROOT = join(import.meta.dirname, "..");
const ENV_FILE = join(ROOT, ".env");

export function saveEnv(key: string, value: string) {
  const lines = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, "utf8").split("\n") : [];
  const kept = lines.filter((l) => l && !l.startsWith(`${key}=`));
  kept.push(`${key}='${value.replaceAll("'", String.raw`'\''`)}'`);
  writeFileSync(ENV_FILE, kept.join("\n") + "\n", { mode: 0o600 });
  process.env[key] = value;
}

export function need(key: string): string {
  const v = process.env[key];
  if (!v) {
    throw new Error(`${key} is not set. Run vp run status first.`);
  }
  return v;
}

export function saveResult(name: string, data: unknown) {
  const file = join(ROOT, "results", `${name}.json`);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(
    file,
    JSON.stringify(data, (_, v) => (typeof v === "bigint" ? v.toString() : v), 2) + "\n",
  );
  console.log(`saved results/${name}.json`);
}

export function loadResult<T>(name: string): T | null {
  const file = join(ROOT, "results", `${name}.json`);
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : null;
}

export const sleep = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
