import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useDashboard } from "@/components/shell/dashboard-context";
import { Withdraw } from "@/components/views/withdraw";
import { parseWalletParam } from "@/lib/filters";
import type { WithdrawSearch } from "@/lib/filters";
import { refreshed } from "@/lib/wire";
import { getBalances } from "@/server/activity";

export const Route = createFileRoute("/_dashboard/withdraw")({
  validateSearch: (search: { readonly wallet?: unknown }): WithdrawSearch => ({
    wallet: parseWalletParam(search.wallet),
  }),
  loader: () => ({ balances: getBalances() }),
  component: WithdrawPage,
});

function WithdrawPage() {
  const { wallet } = Route.useSearch();
  const { balances } = Route.useLoaderData();
  const navigate = Route.useNavigate();
  const readBalances = useServerFn(getBalances);
  return (
    <Withdraw
      data={useDashboard().data}
      wallet={wallet}
      onWallet={(next) => void navigate({ search: { wallet: next }, replace: true })}
      balances={balances}
      refresh={() => refreshed(() => readBalances())}
    />
  );
}
