import { WifiSlashIcon } from "@phosphor-icons/react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export function CheckingSession() {
  return (
    <div
      className="flex min-h-dvh items-center justify-center"
      role="status"
      aria-label="Checking your session"
    >
      <Spinner />
    </div>
  );
}

export function RayUnreachable({ onRetry }: { readonly onRetry: () => void }) {
  return (
    <div className="flex min-h-dvh items-center justify-center p-6">
      <Alert className="max-w-md">
        <WifiSlashIcon />
        <AlertTitle>Ray didn’t answer</AlertTitle>
        <AlertDescription className="flex flex-col items-start gap-3">
          <span>Check your connection and try again.</span>
          <Button size="sm" onClick={onRetry}>
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    </div>
  );
}
