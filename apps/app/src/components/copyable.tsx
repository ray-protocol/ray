import { CopyButton } from "@/components/copy-button";

type CopyableProps = { readonly label: string; readonly value: string };

export function Copyable({ label, value }: CopyableProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{label}</span>
        <CopyButton text={value} label={`Copy the ${label}`} />
      </div>
      <code className="border bg-muted/50 px-3 py-2.5 font-mono text-xs leading-snug [overflow-wrap:anywhere] sm:text-[13px]">
        {value}
      </code>
    </div>
  );
}
