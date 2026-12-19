import { spawn } from "node:child_process";
import type { ChildProcess } from "node:child_process";
import { openSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { Result, TaggedError } from "better-result";

export class StepFailedError extends TaggedError("StepFailedError")<{
  step: string;
  message: string;
}> {}

export type Command = {
  readonly name: string;
  readonly command: string;
  readonly args: ReadonlyArray<string>;
  readonly cwd: string;
  readonly env?: Readonly<Record<string, string>>;
};

const started: Array<ChildProcess> = [];

export function stopAll(): void {
  for (const child of started) {
    const { pid } = child;
    if (pid !== undefined && child.exitCode === null) {
      Result.try(() => process.kill(-pid, "SIGTERM"));
    }
  }
}

export function startInBackground(command: Command, log: string): ChildProcess {
  const out = openSync(log, "w");
  const child = spawn(command.command, command.args, {
    cwd: command.cwd,
    env: { ...process.env, ...command.env },
    stdio: ["ignore", out, out],
    detached: true,
  });
  child.unref();
  started.push(child);
  return child;
}

export function runToEnd(command: Command): Promise<Result<void, StepFailedError>> {
  return new Promise((done) => {
    const child = spawn(command.command, command.args, {
      cwd: command.cwd,
      env: { ...process.env, ...command.env },
      stdio: "inherit",
    });
    child.on("error", (error) => {
      done(Result.err(new StepFailedError({ step: command.name, message: error.message })));
    });
    child.on("exit", (code) => {
      done(
        code === 0
          ? Result.ok(undefined)
          : Result.err(
              new StepFailedError({
                step: command.name,
                message: `${command.name} exited with code ${code ?? "none"}`,
              }),
            ),
      );
    });
  });
}

export async function answers(url: string, status: (code: number) => boolean): Promise<boolean> {
  const response = await Result.tryPromise(() => fetch(url, { signal: AbortSignal.timeout(5000) }));
  return response.isOk() && status(response.value.status);
}

export async function waitFor(
  step: string,
  ready: () => Promise<boolean>,
  { stopped, timeoutMs, log }: Readonly<{ stopped: () => boolean; timeoutMs: number; log: string }>,
): Promise<Result<void, StepFailedError>> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (stopped()) {
      return Result.err(
        new StepFailedError({ step, message: `${step} stopped. Its output is in ${log}` }),
      );
    }
    if (await ready()) {
      return Result.ok(undefined);
    }
    await sleep(1000);
  }
  return Result.err(
    new StepFailedError({
      step,
      message: `${step} didn't start in ${timeoutMs / 1000} seconds. Its output is in ${log}`,
    }),
  );
}
