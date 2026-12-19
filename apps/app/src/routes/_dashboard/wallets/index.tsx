import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useDashboard } from "@/components/shell/dashboard-context";
import { Wallets } from "@/components/views/wallets";
import { refreshed } from "@/lib/wire";
import { getBalances } from "@/server/activity";

export const Route = createFileRoute("/_dashboard/wallets/")({
  loader: () => ({ balances: getBalances() }),
  component: WalletsPage,
});

function WalletsPage() {
  const { data } = useDashboard();
  const { balances } = Route.useLoaderData();
  const readBalances = useServerFn(getBalances);
  const navigate = useNavigate();
  return (
    <Wallets
      data={data}
      balances={balances}
      refresh={() => refreshed(() => readBalances())}
      onWalletCreated={(index) =>
        void navigate({ to: "/wallets/$walletIndex", params: { walletIndex: index } })
      }
    />
  );
}
