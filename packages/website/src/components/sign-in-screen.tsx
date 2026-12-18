import { AlertCircleIcon, WalletIcon } from "lucide-react";
import { useState } from "react";
import { CodeView } from "@/components/code-view";
import { RayMark } from "@/components/ray-mark";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { signIn } from "@/lib/session";
import type { Session, SignInStep } from "@/lib/session";
import { integrationSnippet, WALLET_ID_PLACEHOLDER } from "@/lib/snippet";

type SignInState =
  | { readonly status: "idle" }
  | { readonly status: "busy"; readonly step: SignInStep }
  | { readonly status: "failed"; readonly message: string };

const STEP_LABEL: Readonly<Record<SignInStep, string>> = {
  connecting: "Pick your wallet",
  signing: "Sign the challenge in your wallet",
  checking: "Checking the signature",
};

const WALLETS = "Varial, xBull, LOBSTR, Hana, Albedo and Rabet";

type SignInScreenProps = { readonly onSignedIn: (session: Session) => void };

export function SignInScreen({ onSignedIn }: SignInScreenProps) {
  const [state, setState] = useState<SignInState>({ status: "idle" });

  const start = async () => {
    const session = await signIn((step) => setState({ status: "busy", step }));
    if (session.isErr()) {
      setState(
        session.error._tag === "WalletClosedError"
          ? { status: "idle" }
          : { status: "failed", message: session.error.message },
      );
      return;
    }
    onSignedIn(session.value);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6">
        <div className="flex items-center gap-2">
          <RayMark className="h-4 w-12 text-foreground" />
          <span className="text-sm font-medium">Ray</span>
        </div>
        <Badge variant="outline">Stellar testnet</Badge>
      </header>
      <main className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-6 py-12 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
        <section className="enter flex flex-col gap-6" aria-labelledby="sign-in-title">
          <h1 id="sign-in-title" className="text-4xl leading-[1.05] text-balance sm:text-5xl">
            x402 payments on EVM chains for Stellar sellers
          </h1>
          <p className="max-w-xl text-base text-pretty text-muted-foreground">
            Buyers pay USDC on Base Sepolia, Arbitrum Sepolia or Arc testnet into one Receiving
            address. Only your Stellar wallet can move that money, and it withdraws to Stellar
            through CCTP.
          </p>
          <div className="flex flex-col items-start gap-3">
            <Button
              size="lg"
              className="h-11 px-4 text-sm"
              disabled={state.status === "busy"}
              onClick={() => void start()}
            >
              {state.status === "busy" ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <WalletIcon data-icon="inline-start" />
              )}
              {state.status === "busy" ? STEP_LABEL[state.step] : "Connect a Stellar wallet"}
            </Button>
            <p className="max-w-md text-sm text-muted-foreground">
              Your wallet signs a SEP-10 challenge to prove the account is yours. It costs nothing
              and sends nothing on-chain. {WALLETS} work.
            </p>
          </div>
          {state.status === "failed" ? (
            <Alert variant="destructive" className="max-w-xl">
              <AlertCircleIcon />
              <AlertTitle>Sign-in stopped</AlertTitle>
              <AlertDescription>{state.message}</AlertDescription>
            </Alert>
          ) : null}
        </section>
        <section
          className="enter min-w-0 [animation-delay:80ms]"
          aria-label="The code your server adds"
        >
          <CodeView
            file="server.ts"
            code={integrationSnippet(WALLET_ID_PLACEHOLDER)}
            highlight={WALLET_ID_PLACEHOLDER}
            copyable={false}
          />
        </section>
      </main>
    </div>
  );
}
