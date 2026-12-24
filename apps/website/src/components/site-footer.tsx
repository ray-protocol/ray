import { Logo } from "#/components/brand";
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

export function SiteFooter() {
  return (
    <footer className="border-t border-border pt-10 pb-12 sm:pt-12 sm:pb-16">
      <div className="wrap flex flex-col gap-8 text-sm sm:gap-10">
        <div className="grid grid-cols-2 gap-x-3 gap-y-6 text-[13px] sm:grid-cols-3 sm:gap-x-6 sm:text-sm lg:grid-cols-12">
          <div className="col-span-2 hidden sm:col-span-3 sm:flex lg:col-span-6">
            <a href="#top" aria-label="Ray home" className="flex h-11 items-center self-start">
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
        <p className="text-[13px] text-muted-foreground">
          Open source under the Apache License 2.0. Product names and logos are trademarks of their
          owners.
        </p>
      </div>
    </footer>
  );
}
