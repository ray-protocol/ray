import type { ApiKeyRecord, Limited, UnifiedWallet } from "@rayprotocol/core/owners";
import { Outlet, createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { LoadFailed } from "@/components/load-failed";
import { DashboardShell } from "@/components/shell/dashboard";
import { DashboardContext } from "@/components/shell/dashboard-context";
import { CheckingSession, RayUnreachable } from "@/components/shell/session-status";
import { sendToSignIn } from "@/lib/redirect";
import { loadWallet } from "@/lib/session";
import { useOwnerData } from "@/lib/use-owner-data";
import { callServer } from "@/lib/wire";
import { getOwnerData } from "@/server/owner";
import { getSignedInOwner, signOut } from "@/server/sign-in";

type Loaded = {
  readonly owner: string;
  readonly wallets: Limited<UnifiedWallet>;
  readonly apiKeys: Limited<ApiKeyRecord>;
};

export const Route = createFileRoute("/_dashboard")({
  beforeLoad: async ({ location }) => {
    const owner = await getSignedInOwner();
    return { owner: owner ?? sendToSignIn(location.href) };
  },
  loader: () => getOwnerData(),
  pendingComponent: CheckingSession,
  errorComponent: DashboardUnreachable,
  component: DashboardLayout,
});

function DashboardUnreachable() {
  const router = useRouter();
  return <RayUnreachable onRetry={() => void router.invalidate()} />;
}

function DashboardLayout() {
  const loaded = Route.useLoaderData();
  const router = useRouter();
  return loaded.ok ? (
    <SignedIn loaded={loaded.value} />
  ) : (
    <main className="mx-auto w-full max-w-xl p-8">
      <LoadFailed
        what="Unified Wallets and API keys"
        message={loaded.message}
        onRetry={() => void router.invalidate()}
      />
    </main>
  );
}

function SignedIn({ loaded }: { readonly loaded: Loaded }) {
  const navigate = useNavigate();
  const endSession = useServerFn(signOut);
  const data = useOwnerData(loaded);

  const leave = async () => {
    await callServer(() => endSession());
    void loadWallet().then((wallet) => wallet.map(({ disconnectWallet }) => disconnectWallet()));
    await navigate({ to: "/sign-in" });
  };

  return (
    <DashboardContext value={{ owner: loaded.owner, data }}>
      <DashboardShell owner={loaded.owner} data={data} onSignOut={() => void leave()}>
        <Outlet />
      </DashboardShell>
    </DashboardContext>
  );
}
