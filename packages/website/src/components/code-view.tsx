import { CopyButton } from "@/components/copy-button";

type CodeViewProps = {
  readonly file: string;
  readonly code: string;
  readonly highlight: string;
  readonly copyable: boolean;
};

export function CodeView({ file, code, highlight, copyable }: CodeViewProps) {
  const [before, ...after] = code.split(highlight);
  return (
    <div className="flex min-w-0 flex-col overflow-hidden rounded-lg bg-inverse text-inverse-foreground">
      <div className="flex h-10 items-center justify-between border-b border-white/10 pr-1 pl-4">
        <span className="font-mono text-xs text-inverse-muted">{file}</span>
        {copyable ? (
          <div className="text-inverse-foreground [&_button:hover]:bg-white/10 [&_button:hover]:text-inverse-foreground">
            <CopyButton text={code} label={`Copy ${file}`} />
          </div>
        ) : null}
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[12.5px] leading-relaxed">
        <code>
          {before}
          {after.length > 0 ? (
            <mark className="bg-accent/90 px-0.5 text-accent-foreground">{highlight}</mark>
          ) : null}
          {after.join(highlight)}
        </code>
      </pre>
    </div>
  );
}
