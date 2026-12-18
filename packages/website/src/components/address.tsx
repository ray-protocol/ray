import { CopyButton } from "@/components/copy-button";

type AddressProps = { readonly label: string; readonly value: string };

export function Address({ label, value }: AddressProps) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-xs text-muted-foreground">{label}</span>
      <div className="flex min-w-0 items-start gap-1">
        <code className="min-w-0 flex-1 pt-1.5 font-mono text-[13px] leading-snug [overflow-wrap:anywhere]">
          {value}
        </code>
        <CopyButton text={value} label={`Copy the ${label}`} />
      </div>
    </div>
  );
}
