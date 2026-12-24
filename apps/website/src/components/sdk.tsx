import { LinkButton } from "#/components/link-button";
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockLine,
  CodeBlockTitle,
} from "#/components/ui/code-block";
import { useHighlightedCode } from "#/hooks/use-highlighted-code";
import { SITE } from "#/lib/site";

const INSTALL = "npm i @rayprotocol/x402";

const SERVER = `import { accepts } from "@rayprotocol/x402";

const routes = {
  "GET /weather": {
    accepts: await accepts({
      walletId: "ray_q4m7tn2kx9...",
      price: "$0.01",
      env: "testnet",
      facilitator,
    }),
  },
};

app.use(paymentMiddleware(routes, server));`;

const RAY_LINES: ReadonlySet<number> = new Set([0, 4, 5, 6, 7, 8, 9]);

function InstallCommand() {
  const lines = useHighlightedCode(INSTALL, "bash");
  return (
    <CodeBlock className="rounded-xl border-border bg-background dark:bg-background">
      <CodeBlockActions>
        <CodeBlockCopyButton value={INSTALL} aria-label="Copy the install command" />
      </CodeBlockActions>
      <CodeBlockContent className="px-4 py-3.5 text-[13px]/6">
        {lines.map((line, index) => (
          <CodeBlockLine
            key={index}
            className="-mx-4 px-4 before:me-2 before:text-muted-foreground before:content-['$'] before:select-none"
          >
            {line}
          </CodeBlockLine>
        ))}
      </CodeBlockContent>
    </CodeBlock>
  );
}

function ServerCode() {
  const lines = useHighlightedCode(SERVER, "typescript");
  return (
    <CodeBlock
      data-ui=""
      className="self-start rounded-2xl border-border bg-background lg:col-span-6 lg:col-start-7 dark:bg-background"
    >
      <CodeBlockHeader className="h-11 border-b border-border px-5 pt-0">
        <CodeBlockTitle className="font-mono font-normal text-muted-foreground">
          server.ts
        </CodeBlockTitle>
        <CodeBlockActions>
          <CodeBlockCopyButton value={SERVER} aria-label="Copy server.ts" />
        </CodeBlockActions>
      </CodeBlockHeader>
      <CodeBlockContent
        aria-label="server.ts"
        className="px-5 py-4 text-[12px]/[1.75] sm:text-[13px]/[1.75]"
      >
        {lines.map((line, index) =>
          RAY_LINES.has(index) ? (
            <CodeBlockLine
              key={index}
              variant="highlighted"
              className="-mx-5 bg-foreground/[0.06] px-5"
            >
              {line}
            </CodeBlockLine>
          ) : (
            <CodeBlockLine key={index} className="-mx-5 px-5 opacity-45">
              {line}
            </CodeBlockLine>
          ),
        )}
      </CodeBlockContent>
    </CodeBlock>
  );
}

export function Sdk() {
  return (
    <section id="sdk" className="section ground-surface pb-(--padt)" style={{ "--h": 0 }}>
      <div className="wrap grid h-full content-start gap-10 lg:grid-cols-12 lg:gap-6">
        <div className="flex flex-col items-start gap-6 lg:col-span-5">
          <h2 className="text-[32px]/[1.1] tracking-[-0.03em] sm:text-5xl/[1.05]">
            Add Ray to your paywalled APIs
          </h2>
          <InstallCommand />
          <LinkButton
            href={SITE.quickstart}
            variant="outline"
            size="lg"
            className="h-11 px-5 text-sm"
          >
            Read the quickstart
          </LinkButton>
        </div>
        <ServerCode />
      </div>
    </section>
  );
}
