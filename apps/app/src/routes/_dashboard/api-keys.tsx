import { createFileRoute } from "@tanstack/react-router";
import { useDashboard } from "@/components/shell/dashboard-context";
import { ApiKeys } from "@/components/views/api-keys";

export const Route = createFileRoute("/_dashboard/api-keys")({
  component: ApiKeysPage,
});

function ApiKeysPage() {
  return <ApiKeys data={useDashboard().data} />;
}
