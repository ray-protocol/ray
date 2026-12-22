import { CopyButton } from "@/components/copy-button";
import { cn } from "@/lib/utils";

type CopyableProps = {
  readonly label: string;
  readonly value: string;
  readonly compact?: boolean;
};

export function Copyable({ label, value, compact = false }: CopyableProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className="-mr-1.5">
          <CopyButton text={value} label={`Copy the ${label}`} />
        </span>
      </div>
      <code
        className={cn(
          "border bg-muted/50 px-2.5 py-2.5 font-mono text-xs leading-snug [overflow-wrap:anywhere] sm:px-3",
          compact ? "" : "sm:text-[13px]",
        )}
      >
        {value}
      </code>
    </div>
  );
}
