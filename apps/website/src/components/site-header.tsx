import { Logo } from "#/components/brand";
import { LinkButton } from "#/components/link-button";
import { SITE } from "#/lib/site";

const LINKS = [
  { label: "How it works", href: "#how-it-works" },
  { label: "SDK", href: "#sdk" },
  { label: "Questions", href: "#questions" },
  { label: "Docs", href: SITE.docs },
] as const;

export function SiteHeader() {
  return (
    <header className="nav fixed inset-x-0 top-0 z-50 h-(--nav) border-b border-border bg-background">
      <a
        href="#main"
        className="sr-only rounded-lg bg-foreground px-4 py-3 text-sm text-background focus:not-sr-only focus:fixed focus:top-3 focus:left-(--gut) focus:z-[60]"
      >
        Skip to content
      </a>
      <div className="wrap flex h-full items-center justify-between gap-6">
        <a
          href="#top"
          className="nav__logo flex h-11 items-center gap-2.5 rounded-lg"
          aria-label="Ray home"
        >
          <Logo className="h-[18px] w-3.5" />
          <span className="text-[15px] font-medium tracking-tight">Ray</span>
        </a>
        <nav aria-label="Main" className="nav__actions flex items-center gap-1 sm:gap-2">
          <ul className="hidden items-center gap-1 md:flex">
            {LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  className="flex h-11 items-center rounded-lg px-3 text-sm text-muted-foreground transition-[color] duration-150 hover:text-foreground"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
          <LinkButton href={SITE.app} className="h-11 px-4 text-sm sm:h-9">
            Open app
          </LinkButton>
        </nav>
      </div>
    </header>
  );
}
