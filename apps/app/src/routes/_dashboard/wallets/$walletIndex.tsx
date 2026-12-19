import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useDashboard } from "@/components/shell/dashboard-context";
import { WalletDetail } from "@/components/views/wallet-detail";
import { callServer } from "@/lib/wire";
import { getWalletActivity } from "@/server/activity";

export const Route = createFileRoute("/_dashboard/wallets/$walletIndex")({
  params: {
    parse: ({ walletIndex }) => ({ walletIndex: Number(walletIndex) }),
    stringify: ({ walletIndex }) => ({ walletIndex: String(walletIndex) }),
  },
  loader: ({ params }) => ({
    activity: getWalletActivity({ data: { index: params.walletIndex } }),
  }),
  component: WalletPage,
});

function WalletPage() {
  const { walletIndex } = Route.useParams();
  const { activity } = Route.useLoaderData();
  const readActivity = useServerFn(getWalletActivity);
  const refresh = async () =>
    (await callServer(() => readActivity({ data: { index: walletIndex } }))).match({
      ok: (value) => ({ ok: true as const, value }),
      err: () => undefined,
    });
  return (
    <WalletDetail
      index={walletIndex}
      data={useDashboard().data}
      activity={activity}
      refresh={refresh}
    />
  );
}
