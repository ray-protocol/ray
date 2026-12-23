import { CopyButton } from "@/components/copy-button";
import {
  CodeBlock as Block,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import { useHighlightedCode } from "@/hooks/use-highlighted-code";

type CodeBlockProps = {
  readonly file: string;
  readonly code: string;
  readonly emphasis?: string;
  readonly numbered?: boolean;
  readonly copyLabel?: string;
  readonly language?: "tsx" | "shell" | "env";
};

export function CodeBlock({
  file,
  code,
  emphasis,
  numbered = true,
  copyLabel,
  language = "tsx",
}: CodeBlockProps) {
  const source = code.trimEnd();
  const text = source.split("\n");
  const highlighted = useHighlightedCode(source, language === "env" ? "shell" : language);
  const lines = language === "env" ? text : highlighted;
  return (
    <Block>
      <CodeBlockHeader>
        <CodeBlockTitle className="font-mono font-normal text-muted-foreground">
          {file}
        </CodeBlockTitle>
        <CodeBlockActions>
          <CopyButton text={source} label={copyLabel ?? `Copy ${file}`} />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent lineNumbers={numbered} className="text-xs sm:text-[13px]">
        {lines.map((line, index) => (
          <CodeBlockLine
            key={index}
            variant={
              emphasis !== undefined && (text[index] ?? "").includes(emphasis)
                ? "highlighted"
                : "default"
            }
            className={
              language === "shell"
                ? "before:me-2 before:text-muted-foreground before:content-['$'] before:select-none"
                : undefined
            }
          >
            {line}
          </CodeBlockLine>
        ))}
      </CodeBlockContent>
    </Block>
  );
}
