import { AlertCircleIcon } from "lucide-react";
import { useState } from "react";
import { ChainOrbit } from "@/components/chain-orbit";
import { Logo } from "@/components/logo";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { signInWithWallet } from "@/lib/session";
import type { SignInServer, SignInStep } from "@/lib/session";

type SignInState =
  | { readonly status: "idle" }
  | { readonly status: "busy"; readonly step: SignInStep }
  | { readonly status: "failed"; readonly message: string };

const STEP_LABEL: Readonly<Record<SignInStep, string>> = {
  connecting: "Pick your wallet",
  signing: "Sign the challenge in your wallet",
  checking: "Checking the signature…",
};

type SignInScreenProps = {
  readonly server: SignInServer;
  readonly onSignedIn: (owner: string) => void;
};

export function SignInScreen({ server, onSignedIn }: SignInScreenProps) {
  const [state, setState] = useState<SignInState>({ status: "idle" });

  const start = async () => {
    const owner = await signInWithWallet(server, (step) => setState({ status: "busy", step }));
    if (owner.isErr()) {
      setState(
        owner.error._tag === "WalletClosedError"
          ? { status: "idle" }
          : { status: "failed", message: owner.error.message },
      );
      return;
    }
    onSignedIn(owner.value);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6">
        <div className="flex items-center gap-2">
          <Logo className="h-5 w-4" />
          <span className="text-sm font-medium">Ray</span>
        </div>
        <Badge variant="outline">Stellar testnet</Badge>
      </header>
      <main className="mx-auto grid w-full max-w-6xl flex-1 content-center items-center gap-10 px-6 py-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
        <section className="enter flex flex-col gap-6" aria-labelledby="sign-in-title">
          <h1 id="sign-in-title" className="text-4xl leading-[1.05] text-balance sm:text-5xl">
            Charge AI agents for your API, on any chain
          </h1>
          <p className="max-w-md text-base text-pretty text-muted-foreground">
            Agents pay per request, and every payment lands in one place on Stellar.
          </p>
          <Button
            size="lg"
            className="h-11 self-start px-4 text-sm"
            disabled={state.status === "busy"}
            onClick={() => void start()}
          >
            {state.status === "busy" ? <Spinner data-icon="inline-start" /> : null}
            {state.status === "busy" ? STEP_LABEL[state.step] : "Connect a Stellar wallet"}
          </Button>
          {state.status === "failed" ? (
            <Alert variant="destructive" className="max-w-xl">
              <AlertCircleIcon />
              <AlertTitle>Sign-in stopped</AlertTitle>
              <AlertDescription>{state.message}</AlertDescription>
            </Alert>
          ) : null}
        </section>
        <section
          className="enter order-first min-w-0 [animation-delay:80ms] lg:order-none"
          aria-label="Chains orbiting Stellar"
        >
          <ChainOrbit />
        </section>
      </main>
    </div>
  );
}
