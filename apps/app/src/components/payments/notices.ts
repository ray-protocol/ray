import type { ChainActivity, WalletActivity } from "@rayprotocol/core/activity";
import { evmTestnet } from "@rayprotocol/core/chains";
import { REFRESH_SECONDS } from "@/components/chain-balances";

export const CATCH_UP_MS = 2000;

const NAMES = new Intl.ListFormat("en-US", { type: "conjunction" });

const namesWhere = (chains: ReadonlyArray<ChainActivity>, scan: ChainActivity["scan"]): string =>
  NAMES.format([
    ...new Set(
      chains.flatMap((chain) =>
        chain.scan === scan ? [evmTestnet(chain.balance.chain).name] : [],
      ),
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
      : `Ray shows the ${shownNewest} newest payments of each Unified Wallet.`,
    behind === ""
      ? ""
      : `Ray is still reading earlier blocks on ${behind}, so older payments may be missing.`,
    failed === ""
      ? ""
      : `Ray couldn’t read the latest blocks on ${failed}. It tries again in ${REFRESH_SECONDS} seconds.`,
    refreshFailed
      ? `Ray couldn’t refresh this page. It tries again in ${REFRESH_SECONDS} seconds.`
      : "",
  ].filter((notice) => notice !== "");
}
