import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Dashboard } from "@/components/dashboard";
import { SignInScreen } from "@/components/sign-in-screen";
import { Spinner } from "@/components/ui/spinner";
import { ownerOf } from "@/lib/api";
import { forgetSession, loadWallet, savedSession, saveSession } from "@/lib/session";
import type { Session } from "@/lib/session";

type AppState =
  | { readonly status: "checking"; readonly token: string }
  | { readonly status: "signed-out" }
  | { readonly status: "signed-in"; readonly session: Session };

const initialState = (): AppState => {
  const saved = savedSession();
  return saved === undefined
    ? { status: "signed-out" }
    : { status: "checking", token: saved.token };
};

export function App() {
  const [state, setState] = useState<AppState>(initialState);

  useEffect(() => {
    if (state.status !== "checking") {
      return;
    }
    const { token } = state;
    void ownerOf(token).then((owner) => {
      if (owner.isErr()) {
        forgetSession();
        setState({ status: "signed-out" });
        return;
      }
      setState({ status: "signed-in", session: { owner: owner.value, token } });
    });
  }, [state]);

  const signedIn = useCallback((session: Session) => {
    saveSession(session);
    setState({ status: "signed-in", session });
  }, []);

  const signOut = useCallback((reason: string | undefined) => {
    forgetSession();
    void loadWallet().then((wallet) => wallet.map(({ disconnectWallet }) => disconnectWallet()));
    setState({ status: "signed-out" });
    if (reason !== undefined) {
      toast.info(reason);
    }
  }, []);

  switch (state.status) {
    case "checking":
      return (
        <div
          className="flex min-h-dvh items-center justify-center"
          role="status"
          aria-label="Checking your session"
        >
          <Spinner />
        </div>
      );
    case "signed-out":
      return <SignInScreen onSignedIn={signedIn} />;
    case "signed-in":
      return <Dashboard session={state.session} onSignOut={signOut} />;
    default: {
      const unreachable: never = state;
      return unreachable;
    }
  }
}
