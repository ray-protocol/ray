import type { WithdrawalView } from "@rayprotocol/core/relayer";
import { getWithdrawals } from "@/server/withdrawals";
import { callServer } from "./wire.ts";
import { usePolled } from "./use-polled.ts";
import type { Polled } from "./use-polled.ts";

export const IN_PROGRESS_MS = 3000;
export const IDLE_MS = 30_000;

export type Withdrawals = Polled<ReadonlyArray<WithdrawalView>>;

const delayFor = (latest: ReadonlyArray<WithdrawalView> | undefined): number =>
  latest?.some(({ status }) => status === "In progress") === true ? IN_PROGRESS_MS : IDLE_MS;

export const inProgress = (withdrawals: Withdrawals): number =>
  withdrawals.value?.filter(({ status }) => status === "In progress").length ?? 0;

export function useWithdrawals(owner: string, index: number, refreshKey: number): Withdrawals {
  return usePolled(
    () => callServer(() => getWithdrawals({ data: { index } })),
    delayFor,
    `${owner}-${index}-${refreshKey}`,
  );
}
