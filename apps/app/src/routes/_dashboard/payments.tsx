import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useDashboard } from "@/components/shell/dashboard-context";
import { Payments } from "@/components/views/payments";
import { parseChainParam, parseWalletParam } from "@/lib/filters";
import type { PaymentsSearch } from "@/lib/filters";
import { refreshed } from "@/lib/wire";
import { getOwnerActivity } from "@/server/activity";

export const Route = createFileRoute("/_dashboard/payments")({
  validateSearch: (search: {
    readonly wallet?: unknown;
    readonly chain?: unknown;
  }): PaymentsSearch => ({
    wallet: parseWalletParam(search.wallet),
    chain: parseChainParam(search.chain),
  }),
  loader: () => ({ activity: getOwnerActivity() }),
  component: PaymentsPage,
});

function PaymentsPage() {
  const { wallet, chain } = Route.useSearch();
  const { activity } = Route.useLoaderData();
  const navigate = Route.useNavigate();
  const readActivity = useServerFn(getOwnerActivity);
  return (
    <Payments
      data={useDashboard().data}
      wallet={wallet}
      chain={chain}
      onFilter={(next) => void navigate({ search: next, replace: true })}
      activity={activity}
      refresh={() => refreshed(() => readActivity())}
    />
  );
}
