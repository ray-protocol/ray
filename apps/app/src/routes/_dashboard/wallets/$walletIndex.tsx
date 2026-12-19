import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useDashboard } from "@/components/shell/dashboard-context";
import { WalletDetail } from "@/components/views/wallet-detail";
import { parseWalletTab } from "@/lib/wallet-tab";
import type { WalletSearch } from "@/lib/wallet-tab";
import { refreshed } from "@/lib/wire";
import { getWalletActivity } from "@/server/activity";

export const Route = createFileRoute("/_dashboard/wallets/$walletIndex")({
  params: {
    parse: ({ walletIndex }) => ({ walletIndex: Number(walletIndex) }),
    stringify: ({ walletIndex }) => ({ walletIndex: String(walletIndex) }),
  },
  validateSearch: (search: { readonly tab?: unknown }): WalletSearch => ({
    tab: parseWalletTab(search.tab) === "withdrawals" ? "withdrawals" : undefined,
  }),
  loader: ({ params }) => ({
    activity: getWalletActivity({ data: { index: params.walletIndex } }),
  }),
  component: WalletPage,
});

function WalletPage() {
  const { walletIndex } = Route.useParams();
  const tab = parseWalletTab(Route.useSearch().tab);
  const navigate = Route.useNavigate();
  const { activity } = Route.useLoaderData();
  const readActivity = useServerFn(getWalletActivity);
  return (
    <WalletDetail
      index={walletIndex}
      tab={tab}
      onTab={(next) =>
        void navigate({ search: { tab: next === "payments" ? undefined : next }, replace: true })
      }
      data={useDashboard().data}
      activity={activity}
      refresh={() => refreshed(() => readActivity({ data: { index: walletIndex } }))}
    />
  );
}
