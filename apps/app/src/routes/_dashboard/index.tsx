import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useDashboard } from "@/components/shell/dashboard-context";
import { Overview } from "@/components/views/overview";
import { getOwnerActivity } from "@/server/activity";

export const Route = createFileRoute("/_dashboard/")({
  loader: () => ({ activity: getOwnerActivity() }),
  component: OverviewPage,
});

function OverviewPage() {
  const { data } = useDashboard();
  const navigate = useNavigate();
  const { activity } = Route.useLoaderData();
  return (
    <Overview
      data={data}
      activity={activity}
      onWalletCreated={(index) =>
        void navigate({ to: "/wallets/$walletIndex", params: { walletIndex: index } })
      }
    />
  );
}
