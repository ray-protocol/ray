import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useDashboard } from "@/components/shell/dashboard-context";
import { Wallets } from "@/components/views/wallets";

export const Route = createFileRoute("/_dashboard/wallets/")({
  component: WalletsPage,
});

function WalletsPage() {
  const { data } = useDashboard();
  const navigate = useNavigate();
  return (
    <Wallets
      data={data}
      onWalletCreated={(index) =>
        void navigate({ to: "/wallets/$walletIndex", params: { walletIndex: index } })
      }
    />
  );
}
