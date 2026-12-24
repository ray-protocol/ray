import { Logo } from "#/components/brand";
import { LinkButton } from "#/components/link-button";
import { SITE } from "#/lib/site";

type FooterGroup = {
  readonly title: string;
  readonly links: ReadonlyArray<{ readonly label: string; readonly href: string }>;
};

const FOOTER_GROUPS: ReadonlyArray<FooterGroup> = [
  {
    title: "Get started",
    links: [
      { label: "How Ray works", href: `${SITE.docs}/how-it-works` },
      { label: "Buyer quickstart", href: `${SITE.docs}/quickstart-buyers` },
      { label: "Docs for AI agents", href: `${SITE.docs}/reference/ai` },
    ],
  },
  {
    title: "Concepts",
    links: [
      { label: "Unified Wallets", href: `${SITE.docs}/concepts/unified-wallets` },
      { label: "Withdrawals", href: `${SITE.docs}/concepts/withdrawals` },
      { label: "Security", href: `${SITE.docs}/concepts/security` },
    ],
  },
  {
    title: "Developers",
    links: [
      { label: "x402 SDK", href: `${SITE.docs}/sdk` },
      { label: "Facilitator API", href: `${SITE.docs}/api-reference` },
      { label: "GitHub", href: SITE.github },
    ],
  },
];

export function Closing() {
  return (
    <footer id="contact" className="closing section" style={{ "--h": 1 }}>
      <div className="wrap flex h-full flex-col justify-between gap-8 sm:gap-12">
        <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-6">
          <div className="flex flex-col items-start gap-8 lg:col-span-6">
            <h2
              data-moment="word-highlight"
              className="max-w-3xl text-[32px]/[1.05] tracking-[-0.04em] sm:text-6xl/[1]"
            >
              Start getting paid on every chain
            </h2>
            <LinkButton href={SITE.app} size="lg" className="h-12 px-6 text-[15px]">
              Open app
            </LinkButton>
          </div>
        </div>
        <div className="flex flex-col gap-4 border-t border-border pt-5 text-sm sm:gap-6 sm:pt-6 lg:gap-10 lg:pt-10">
          <div className="grid grid-cols-2 gap-x-3 gap-y-4 text-[13px] sm:grid-cols-3 sm:gap-x-6 sm:text-sm lg:grid-cols-12 lg:gap-y-10">
            <div className="col-span-2 hidden flex-col gap-4 sm:col-span-3 sm:flex lg:col-span-6">
              <a
                href="#top"
                aria-label="Ray home"
                className="hidden h-11 items-center self-start lg:flex"
              >
                <Logo className="h-6 w-5" />
              </a>
            </div>
            {FOOTER_GROUPS.map((group) => (
              <nav
                key={group.title}
                aria-label={group.title}
                className="flex flex-col gap-1 lg:col-span-2"
              >
                <h3 className="pb-2 text-sm font-medium tracking-normal">{group.title}</h3>
                <ul className="flex flex-col">
                  {group.links.map((link) => (
                    <li key={link.href}>
                      <a
                        href={link.href}
                        className="flex min-h-9 items-center py-1 text-muted-foreground transition-[color] duration-150 hover:text-foreground"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
          <div className="flex flex-col justify-between gap-2 text-[13px] text-muted-foreground lg:flex-row">
            <span>
              Open source under the Apache License 2.0. Product names and logos are trademarks of
              their owners.
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
