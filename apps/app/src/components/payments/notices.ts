import type { ChainActivity, WalletActivity } from "@rayprotocol/core/activity";
import { rayChain } from "@rayprotocol/core/chains";
import { REFRESH_SECONDS } from "@/components/chain-balances";
import { formatList, plural, seconds } from "@/lib/format";

export const CATCH_UP_MS = 2000;

const namesWhere = (chains: ReadonlyArray<ChainActivity>, scan: ChainActivity["scan"]): string =>
  formatList([
    ...new Set(
      chains.flatMap((chain) => (chain.scan === scan ? [rayChain(chain.balance.chain).name] : [])),
    ),
  ]);

export const isCatchingUp = (activities: ReadonlyArray<WalletActivity>): boolean =>
  activities.some((activity) => activity.chains.some((chain) => chain.scan === "behind"));

export const nextRefreshMs = (activities: ReadonlyArray<WalletActivity>): number =>
  isCatchingUp(activities) ? CATCH_UP_MS : REFRESH_SECONDS * 1000;

export function paymentNotices(
  activities: ReadonlyArray<WalletActivity>,
  refreshFailed: boolean,
): ReadonlyArray<string> {
  const chains = activities.flatMap((activity) => activity.chains);
  const failed = namesWhere(chains, "failed");
  const behind = namesWhere(chains, "behind");
  const shownNewest = activities.find((activity) => activity.more)?.payments.length;
  return [
    shownNewest === undefined
      ? ""
      : `Ray shows the ${plural(shownNewest, { one: "newest payment", other: "newest payments" })} of ${activities.length === 1 ? "this" : "each"} Unified Wallet.`,
    behind === ""
      ? ""
      : `Ray is still reading earlier blocks on ${behind}, so older payments may be missing.`,
    failed === ""
      ? ""
      : `Ray couldn’t read the latest blocks on ${failed}. It tries again in ${seconds(REFRESH_SECONDS)}.`,
    refreshFailed
      ? `Ray couldn’t refresh this page. It tries again in ${seconds(REFRESH_SECONDS)}.`
      : "",
  ].filter((notice) => notice !== "");
}
