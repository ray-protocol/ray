import { WifiOffIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { Dashboard } from "@/components/shell/dashboard";
import { SignInScreen } from "@/components/sign-in-screen";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { Spinner } from "@/components/ui/spinner";
import { ownerOf } from "@/lib/api";
import { useTheme } from "@/lib/theme";
import { forgetSession, loadWallet, savedSession, saveSession } from "@/lib/session";
import type { Session } from "@/lib/session";

type AppState =
  | { readonly status: "checking"; readonly token: string }
  | { readonly status: "unreachable"; readonly token: string; readonly message: string }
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
  const { choice, theme, choose } = useTheme();

  useEffect(() => {
    if (state.status !== "checking") {
      return;
    }
    const { token } = state;
    void ownerOf(token).then((owner) => {
      if (owner.isErr()) {
        if (owner.error._tag === "RayUnreachableError") {
          setState({ status: "unreachable", token, message: owner.error.message });
          return;
        }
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

  return (
    <>
      <Screen state={state} retry={(token) => setState({ status: "checking", token })}>
        {state.status === "signed-out" ? <SignInScreen onSignedIn={signedIn} /> : null}
        {state.status === "signed-in" ? (
          <Dashboard
            session={state.session}
            onSignOut={signOut}
            themeChoice={choice}
            onChooseTheme={choose}
          />
        ) : null}
      </Screen>
      <Toaster theme={theme} position="bottom-right" />
    </>
  );
}

type ScreenProps = {
  readonly state: AppState;
  readonly retry: (token: string) => void;
  readonly children: ReactNode;
};

function Screen({ state, retry, children }: ScreenProps) {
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
    case "unreachable": {
      const { token, message } = state;
      return (
        <div className="flex min-h-dvh items-center justify-center p-6">
          <Alert className="max-w-md">
            <WifiOffIcon />
            <AlertTitle>Ray didn’t answer</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-3">
              <span>{message}</span>
              <Button size="sm" onClick={() => retry(token)}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        </div>
      );
    }
    case "signed-out":
    case "signed-in":
      return children;
    default: {
      const unreachable: never = state;
      return unreachable;
    }
  }
}
