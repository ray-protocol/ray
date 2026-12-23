import { WarningIcon } from "@phosphor-icons/react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

type LoadFailedProps = {
  readonly what: string;
  readonly message: string;
  readonly onRetry: () => void;
};

export function LoadFailed({ what, message, onRetry }: LoadFailedProps) {
  return (
    <Alert variant="destructive">
      <WarningIcon weight="fill" />
      <AlertTitle>Ray couldn’t load your {what}</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-2">
        <span>{message}</span>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Try again
        </Button>
      </AlertDescription>
    </Alert>
  );
}
