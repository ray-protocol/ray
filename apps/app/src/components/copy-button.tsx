import { Result } from "better-result";
import { CheckIcon, CopyIcon } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

const COPIED_MS = 1500;

export const COPY_BLOCKED = "Your browser blocked copying. Select the text and copy it by hand.";

type CopyButtonProps = { readonly text: string; readonly label: string };

export function CopyButton({ text, label }: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) {
      return undefined;
    }
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    const written = await Result.tryPromise(() => navigator.clipboard.writeText(text));
    if (written.isErr()) {
      toast.error(COPY_BLOCKED);
      return;
    }
    setCopied(true);
  };

  return (
    <Button variant="ghost" size="icon-sm" aria-label={label} onClick={() => void copy()}>
      <span role="status" className="sr-only">
        {copied ? "Copied" : ""}
      </span>
      <span className="grid *:col-start-1 *:row-start-1 *:transition-[opacity,scale,filter] *:duration-150 *:ease-out">
        <CopyIcon
          aria-hidden="true"
          className={copied ? "scale-80 opacity-0 blur-[2px]" : "scale-100 opacity-100 blur-none"}
        />
        <CheckIcon
          aria-hidden="true"
          className={copied ? "scale-100 opacity-100 blur-none" : "scale-80 opacity-0 blur-[2px]"}
        />
      </span>
    </Button>
  );
}
