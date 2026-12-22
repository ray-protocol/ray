import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import {
  WITHDRAWAL_STAGES,
  legStatus,
  stellarLegStatus,
  withdrawalStatus,
} from "@rayprotocol/core/withdrawals";
import type { WithdrawalProgress } from "@rayprotocol/core/withdrawals";
import { Result, TaggedError } from "better-result";

export class ProgressFileError extends TaggedError("ProgressFileError")<{
  path: string;
  message: string;
}> {}

type Owned = { readonly owner: string; readonly index: number };

const isProgress = (value: unknown, { owner, index }: Owned): value is WithdrawalProgress =>
  typeof value === "object" &&
  value !== null &&
  "stage" in value &&
  WITHDRAWAL_STAGES.some((stage) => stage === value.stage) &&
  "legs" in value &&
  Array.isArray(value.legs) &&
  "owner" in value &&
  value.owner === owner &&
  "index" in value &&
  value.index === index;

function readProgress(path: string, owned: Owned): WithdrawalProgress | undefined {
  const saved: unknown = JSON.parse(readFileSync(path, "utf8"));
  return isProgress(saved, owned) ? saved : undefined;
}

export function loadProgress(
  path: string,
  owned: Owned,
): Result<WithdrawalProgress | undefined, ProgressFileError> {
  if (!existsSync(path)) {
    return Result.ok(undefined);
  }
  return Result.try({
    try: () => readProgress(path, owned),
    catch: () => new ProgressFileError({ path, message: `${path} isn't JSON` }),
  }).andThen((saved) =>
    saved !== undefined
      ? Result.ok(saved)
      : Result.err(
          new ProgressFileError({
            path,
            message: `${path} isn't a saved Withdrawal of ${owned.owner} #${owned.index}; pass another --out`,
          }),
        ),
  );
}

export function saveProgress(path: string, progress: WithdrawalProgress): void {
  mkdirSync(dirname(path), { recursive: true });
  const { stellarLeg } = progress;
  const status =
    progress.stage === "submitted" ? withdrawalStatus(progress.legs, stellarLeg) : "In progress";
  const legs = progress.legs.map((leg) => ({ ...leg, status: legStatus(leg) }));
  const saved = {
    ...progress,
    status,
    legs,
    stellarLeg:
      stellarLeg === undefined
        ? undefined
        : { ...stellarLeg, status: stellarLegStatus(stellarLeg) },
  };
  writeFileSync(path, `${JSON.stringify(saved, null, 2)}\n`);
}
