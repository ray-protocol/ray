import { existsSync } from "node:fs";
import { parseArgs } from "node:util";
import { Result } from "better-result";

const ENV_FILE = new URL("../.dev.vars", import.meta.url);

if (existsSync(ENV_FILE)) {
  process.loadEnvFile(ENV_FILE);
}

const { values: args } = parseArgs({
  options: {
    owner: { type: "string" },
    url: { type: "string", default: process.env.FACILITATOR_URL ?? "http://localhost:8787" },
  },
});

function fail(message: string): never {
  console.error(`\n✗ ${message}`);
  return process.exit(1);
}

const owner = args.owner ?? fail("Pass the Owner's G… address with --owner.");
const seedToken =
  process.env.SEED_TOKEN ||
  fail("SEED_TOKEN is not set. Put it in packages/facilitator/.dev.vars.");

const response = await Result.tryPromise(() =>
  fetch(new URL(`/owners/${encodeURIComponent(owner)}/api-keys`, args.url), {
    method: "POST",
    headers: { Authorization: `Bearer ${seedToken}` },
  }),
);
if (response.isErr()) {
  fail(`The Facilitator at ${args.url} didn't answer. Is it running (vp run dev)?`);
}
const answer: unknown = (await Result.tryPromise(() => response.value.json())).unwrapOr(undefined);
if (
  !response.value.ok ||
  typeof answer !== "object" ||
  answer === null ||
  !("apiKey" in answer) ||
  typeof answer.apiKey !== "string"
) {
  fail(`The Facilitator answered ${response.value.status}: ${JSON.stringify(answer)}`);
}

console.log(`API key for ${owner}. It is shown once; Ray stores only its hash.\n`);
console.log(answer.apiKey);
