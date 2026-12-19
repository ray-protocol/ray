import { createFileRoute } from "@tanstack/react-router";
import { useDashboard } from "@/components/shell/dashboard-context";
import { WalletDetail } from "@/components/views/wallet-detail";

export const Route = createFileRoute("/_dashboard/wallets/$walletIndex")({
  params: {
    parse: ({ walletIndex }) => ({ walletIndex: Number(walletIndex) }),
    stringify: ({ walletIndex }) => ({ walletIndex: String(walletIndex) }),
  },
  component: WalletPage,
});

function WalletPage() {
  const { walletIndex } = Route.useParams();
  return <WalletDetail index={walletIndex} data={useDashboard().data} />;
}
