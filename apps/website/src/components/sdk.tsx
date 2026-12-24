import { useState } from "react";
import { ChainIcon } from "#/components/brand";
import { LinkButton } from "#/components/link-button";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { CHAINS } from "#/lib/content";
import type { ChainId } from "#/lib/content";
import { SITE } from "#/lib/site";

type Tone = "plain" | "key" | "str";
type Token = readonly [Tone, string];
type Line = ReadonlyArray<Token>;
type Framework = "hono" | "express";

const TONE: Readonly<Record<Tone, string>> = {
  plain: "text-foreground/80",
  key: "text-muted-foreground",
  str: "text-foreground",
};

const ROUTE: ReadonlyArray<Line> = [
  [
    ["str", '  "GET /weather"'],
    ["plain", ": {"],
  ],
  [
    ["plain", "    accepts: "],
    ["key", "await"],
    ["plain", " accepts({"],
  ],
  [["plain", "      walletId,"]],
  [
    ["plain", "      price: "],
    ["str", '"$0.01"'],
    ["plain", ","],
  ],
  [["plain", "      facilitator,"]],
  [["plain", "    }),"]],
  [["plain", "  },"]],
];

const CODE: Readonly<Record<Framework, ReadonlyArray<Line>>> = {
  hono: [
    [
      ["key", "import"],
      ["plain", " { accepts } "],
      ["key", "from"],
      ["str", ' "@rayprotocol/x402"'],
      ["plain", ";"],
    ],
    [
      ["key", "import"],
      ["plain", " { paymentMiddleware } "],
      ["key", "from"],
      ["str", ' "@x402/hono"'],
      ["plain", ";"],
    ],
    [
      ["key", "import"],
      ["plain", " { Hono } "],
      ["key", "from"],
      ["str", ' "hono"'],
      ["plain", ";"],
    ],
    [],
    [
      ["key", "const"],
      ["plain", " routes = {"],
    ],
    ...ROUTE,
    [["plain", "};"]],
    [],
    [
      ["key", "const"],
      ["plain", " app = "],
      ["key", "new"],
      ["plain", " Hono()"],
    ],
    [["plain", "  .use(paymentMiddleware(routes, server))"]],
    [
      ["plain", "  .get("],
      ["str", '"/weather"'],
      ["plain", ", (c) => c.json(forecast));"],
    ],
  ],
  express: [
    [
      ["key", "import"],
      ["plain", " { accepts } "],
      ["key", "from"],
      ["str", ' "@rayprotocol/x402"'],
      ["plain", ";"],
    ],
    [
      ["key", "import"],
      ["plain", " { paymentMiddleware } "],
      ["key", "from"],
      ["str", ' "@x402/express"'],
      ["plain", ";"],
    ],
    [
      ["key", "import"],
      ["plain", " express "],
      ["key", "from"],
      ["str", ' "express"'],
      ["plain", ";"],
    ],
    [],
    [
      ["key", "const"],
      ["plain", " routes = {"],
    ],
    ...ROUTE,
    [["plain", "};"]],
    [],
    [
      ["key", "const"],
      ["plain", " app = express();"],
    ],
    [["plain", "app.use(paymentMiddleware(routes, server));"]],
    [
      ["plain", "app.get("],
      ["str", '"/weather"'],
      ["plain", ", (req, res) => res.json(forecast));"],
    ],
  ],
};

const ACCEPTS: ReadonlyArray<ChainId> = ["base", "arbitrum", "ethereum", "solana", "stellar"];

const isFramework = (value: unknown): value is Framework => value === "hono" || value === "express";

export function Sdk() {
  const [framework, setFramework] = useState<Framework>("hono");
  return (
    <section id="sdk" className="section ground-surface" style={{ "--h": 1 }}>
      <div className="wrap grid h-full grid-rows-[auto_1fr] gap-10 lg:grid-cols-12 lg:grid-rows-1 lg:content-start lg:gap-6">
        <div className="flex flex-col items-start gap-8 lg:col-span-5">
          <h2 className="text-[32px]/[1.1] tracking-[-0.03em] sm:text-5xl/[1.05]">
            Add Ray to your server
          </h2>
          <pre className="w-full overflow-x-auto rounded-xl sm:block border border-border bg-background px-4 py-3.5 font-mono text-[13px]/6">
            <span className="text-muted-foreground">$ </span>npm i @rayprotocol/x402
          </pre>
          <LinkButton
            href={SITE.quickstart}
            variant="outline"
            size="lg"
            className="h-11 px-5 text-sm"
          >
            Read the quickstart
          </LinkButton>
        </div>
        <div
          data-ui=""
          className="flex min-w-0 flex-col self-start overflow-hidden rounded-2xl border border-white/8 bg-background lg:col-span-6 lg:col-start-7"
        >
          <div className="flex h-12 items-center justify-between gap-3 border-b border-border px-3">
            <span className="pl-1 text-[13px] text-foreground">server.ts</span>
            <ToggleGroup
              value={[framework]}
              onValueChange={(values) => {
                const next = values.at(0);
                if (isFramework(next)) {
                  setFramework(next);
                }
              }}
              size="sm"
              aria-label="Framework"
            >
              <ToggleGroupItem value="hono">Hono</ToggleGroupItem>
              <ToggleGroupItem value="express">Express</ToggleGroupItem>
            </ToggleGroup>
          </div>
          <pre
            className="overflow-x-auto p-5 font-mono text-[12px]/[1.7] xl:text-[13px]/[1.7]"
            tabIndex={0}
            aria-label={`server.ts for ${framework === "hono" ? "Hono" : "Express"}`}
          >
            <code key={framework} className="block animate-in duration-300 fade-in">
              {CODE[framework].map((line, row) => (
                <span key={row} className="block min-h-[1.7em]">
                  {line.map(([tone, text], column) => (
                    <span key={column} className={TONE[tone]}>
                      {text}
                    </span>
                  ))}
                </span>
              ))}
            </code>
          </pre>
          <div className="hidden flex-col gap-3 border-t border-border p-5 sm:flex">
            <span className="text-[13px] text-muted-foreground">Accepts payments on</span>
            <ul className="flex flex-wrap gap-2">
              {ACCEPTS.map((chain) => (
                <li
                  key={chain}
                  className="flex h-8 items-center gap-2 rounded-full bg-secondary pr-3 pl-1.5 text-[13px]"
                >
                  <ChainIcon chain={chain} className="size-5 rounded-full" />
                  {CHAINS[chain].name}
                </li>
              ))}
              <li className="flex h-8 items-center rounded-full bg-secondary px-3 text-[13px] text-muted-foreground">
                and more
              </li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
