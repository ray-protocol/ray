import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useDashboard } from "@/components/shell/dashboard-context";
import { Wallets } from "@/components/views/wallets";
import { getBalances } from "@/server/activity";

export const Route = createFileRoute("/_dashboard/wallets/")({
  loader: () => ({ balances: getBalances() }),
  component: WalletsPage,
});

function WalletsPage() {
  const { data } = useDashboard();
  const { balances } = Route.useLoaderData();
  const navigate = useNavigate();
  return (
    <Wallets
      data={data}
      balances={balances}
      onWalletCreated={(index) =>
        void navigate({ to: "/wallets/$walletIndex", params: { walletIndex: index } })
      }
    />
  );
}
