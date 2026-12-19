import { RotateCwIcon, TriangleAlertIcon } from "lucide-react";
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
      <TriangleAlertIcon />
      <AlertTitle>Ray didn’t load your {what}</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-2">
        <span>{message}</span>
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RotateCwIcon data-icon="inline-start" />
          Load them again
        </Button>
      </AlertDescription>
    </Alert>
  );
}
