import { CopyButton } from "@/components/copy-button";
import { truncateMiddle } from "@/lib/format";

type CopyableProps = {
  readonly label: string;
  readonly value: string;
  readonly compact?: boolean;
};

export function Copyable({ label, value, compact = false }: CopyableProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-[13px] font-medium">{label}</span>
      <div className="flex min-w-0 items-center gap-1 rounded-lg bg-muted py-1 pr-1 pl-3">
        <code
          title={compact ? value : undefined}
          className={
            compact
              ? "min-w-0 flex-1 truncate py-1.5 font-mono text-xs leading-snug select-all"
              : "min-w-0 flex-1 py-1.5 font-mono text-xs leading-snug [overflow-wrap:anywhere]"
          }
        >
          {compact ? truncateMiddle(value, 10, 8) : value}
        </code>
        <CopyButton text={value} label={`Copy the ${label}`} />
      </div>
    </div>
  );
}
