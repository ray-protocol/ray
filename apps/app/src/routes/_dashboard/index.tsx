import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useDashboard } from "@/components/shell/dashboard-context";
import { Overview } from "@/components/views/overview";

export const Route = createFileRoute("/_dashboard/")({
  component: OverviewPage,
});

function OverviewPage() {
  const { owner, data } = useDashboard();
  const navigate = useNavigate();
  return (
    <Overview
      owner={owner}
      data={data}
      onWalletCreated={(index) =>
        void navigate({ to: "/wallets/$walletIndex", params: { walletIndex: index } })
      }
    />
  );
}
