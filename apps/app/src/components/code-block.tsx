import { Highlight } from "prism-react-renderer";
import type { PrismTheme } from "prism-react-renderer";
import { CopyButton } from "@/components/copy-button";
import { cn } from "@/lib/utils";

const RAY_THEME: PrismTheme = {
  plain: { color: "#cfcfcf", backgroundColor: "transparent" },
  styles: [
    { types: ["comment"], style: { color: "#5f5f5f", fontStyle: "italic" } },
    {
      types: ["keyword", "module", "control-flow"],
      style: { color: "#8c8c8c", fontStyle: "italic" },
    },
    { types: ["string", "template-string"], style: { color: "#f1f1f1" } },
    { types: ["function", "method"], style: { color: "#ffffff", fontWeight: "500" } },
    { types: ["class-name", "maybe-class-name"], style: { color: "#e6e6e6", fontWeight: "500" } },
    { types: ["number", "boolean"], style: { color: "#f1f1f1" } },
    { types: ["property", "property-access"], style: { color: "#bdbdbd" } },
    { types: ["punctuation", "operator"], style: { color: "#6b6b6b" } },
  ],
};

type CodeBlockProps = {
  readonly file: string;
  readonly code: string;
  readonly emphasis?: string;
  readonly numbered?: boolean;
  readonly copyLabel?: string;
};

export function CodeBlock({ file, code, emphasis, numbered = true, copyLabel }: CodeBlockProps) {
  return (
    <div className="flex min-w-0 flex-col overflow-hidden border border-code-border bg-code text-[#cfcfcf]">
      <div className="flex h-10 items-center justify-between border-b border-white/10 pr-1 pl-4">
        <span className="font-mono text-xs text-[#9a9a9a]">{file}</span>
        <div className="text-[#e8e8e8] [&_button:hover]:bg-white/10 [&_button:hover]:text-white">
          <CopyButton text={code} label={copyLabel ?? `Copy ${file}`} />
        </div>
      </div>
      <Highlight code={code.trimEnd()} language="tsx" theme={RAY_THEME}>
        {({ tokens, getLineProps, getTokenProps }) => (
          <pre className="overflow-x-auto py-4 font-mono text-[12px] leading-[1.7] mask-[linear-gradient(to_right,black_88%,transparent)] sm:text-[12.5px] sm:mask-none">
            <code className="grid">
              {tokens.map((line, lineIndex) => {
                const text = line.map((token) => token.content).join("");
                const lineProps = getLineProps({ line });
                return (
                  <span
                    key={lineIndex}
                    {...lineProps}
                    className={cn(
                      lineProps.className,
                      numbered ? "grid grid-cols-[3rem_1fr] pr-4" : "px-4",
                      emphasis !== undefined &&
                        text.includes(emphasis) &&
                        "bg-white/[0.07] shadow-[inset_2px_0_0_#f1f1f1]",
                    )}
                  >
                    {numbered ? (
                      <span className="pr-4 text-right text-[#5c5c5c] select-none">
                        {lineIndex + 1}
                      </span>
                    ) : (
                      <span className="pr-2 text-[#5c5c5c] select-none">$</span>
                    )}
                    <span>
                      {line.map((token, tokenIndex) => (
                        <span key={tokenIndex} {...getTokenProps({ token })} />
                      ))}
                    </span>
                  </span>
                );
              })}
            </code>
          </pre>
        )}
      </Highlight>
    </div>
  );
}
