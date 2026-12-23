import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Result, panic } from "better-result";

const SDK = fileURLToPath(new URL("../packages/x402/", import.meta.url));
const CONSUMER = fileURLToPath(new URL("x402-consumer.mjs", import.meta.url));
const SUPPORTED = fileURLToPath(
  new URL("../packages/x402/tests/fixtures/ray-testnet-supported.json", import.meta.url),
);

const run = (command: string, args: ReadonlyArray<string>, cwd: string): void => {
  execFileSync(command, args, { cwd, stdio: ["ignore", "inherit", "inherit"] });
};

const tarballIn = (dir: string): string =>
  readdirSync(dir).find((file) => file.endsWith(".tgz")) ??
  panic(`vp pm pack wrote no .tgz file into ${dir}.`);

const checkTarball = (consumer: string): void => {
  run("vp", ["pm", "pack", "--pack-destination", consumer], SDK);
  const tarball = tarballIn(consumer);
  writeFileSync(
    join(consumer, "package.json"),
    JSON.stringify({ name: "ray-x402-consumer", private: true, type: "module" }),
  );
  copyFileSync(CONSUMER, join(consumer, "consumer.mjs"));
  copyFileSync(SUPPORTED, join(consumer, "ray-testnet-supported.json"));
  run("npm", ["install", "--no-audit", "--no-fund", "--ignore-scripts", `./${tarball}`], consumer);
  run("node", ["consumer.mjs"], consumer);
};

const consumer = mkdtempSync(join(tmpdir(), "ray-x402-pack-"));
const checked = Result.try(() => {
  checkTarball(consumer);
});
rmSync(consumer, { recursive: true, force: true });
checked.unwrap("The packed @rayprotocol/x402 failed its check.");
