import { Navigate, Outlet, createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { useCallback } from "react";
import { toast } from "sonner";
import { DashboardShell } from "@/components/shell/dashboard";
import { DashboardContext } from "@/components/shell/dashboard-context";
import { CheckingSession, RayUnreachable } from "@/components/shell/session-status";
import { ownerOf } from "@/lib/api";
import { forgetSession, loadWallet, savedSession } from "@/lib/session";
import type { Session } from "@/lib/session";
import { useOwnerData } from "@/lib/use-owner-data";

type SessionCheck =
  | { readonly status: "signed-in"; readonly session: Session }
  | { readonly status: "signed-out"; readonly from: string }
  | { readonly status: "unreachable" };

export const Route = createFileRoute("/_dashboard")({
  ssr: false,
  staleTime: Number.POSITIVE_INFINITY,
  gcTime: 0,
  loader: async ({ location }): Promise<SessionCheck> => {
    const saved = savedSession();
    if (saved === undefined) {
      return { status: "signed-out", from: location.href };
    }
    const owner = await ownerOf(saved.token);
    if (owner.isOk()) {
      return { status: "signed-in", session: { owner: owner.value, token: saved.token } };
    }
    if (owner.error._tag === "RayUnreachableError") {
      return { status: "unreachable" };
    }
    forgetSession();
    return { status: "signed-out", from: location.href };
  },
  pendingComponent: CheckingSession,
  component: DashboardLayout,
});

function DashboardLayout() {
  const check = Route.useLoaderData();
  const router = useRouter();
  switch (check.status) {
    case "signed-out":
      return <Navigate to="/sign-in" search={{ redirect: check.from }} replace />;
    case "unreachable":
      return <RayUnreachable onRetry={() => void router.invalidate()} />;
    case "signed-in":
      return <SignedIn session={check.session} />;
    default: {
      const unreachable: never = check;
      return unreachable;
    }
  }
}

function SignedIn({ session }: { readonly session: Session }) {
  const navigate = useNavigate();
  const signOut = useCallback(
    (reason: string | undefined) => {
      forgetSession();
      void loadWallet().then((wallet) => wallet.map(({ disconnectWallet }) => disconnectWallet()));
      if (reason !== undefined) {
        toast.info(reason);
      }
      void navigate({ to: "/sign-in" });
    },
    [navigate],
  );
  const data = useOwnerData(session.token, signOut);

  return (
    <DashboardContext value={{ owner: session.owner, data }}>
      <DashboardShell owner={session.owner} data={data} onSignOut={() => signOut(undefined)}>
        <Outlet />
      </DashboardShell>
    </DashboardContext>
  );
}
