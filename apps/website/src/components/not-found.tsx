import { Logo } from "#/components/brand";
import { LinkButton } from "#/components/link-button";

export function NotFound() {
  return (
    <main className="wrap flex min-h-svh flex-col justify-center gap-6 py-24">
      <a
        href="/"
        className="-mx-2 flex h-11 items-center gap-2.5 self-start rounded-lg px-2"
        aria-label="Ray home"
      >
        <Logo className="h-[18px] w-3.5" />
        <span className="font-medium">Ray</span>
      </a>
      <h1 className="text-[40px]/[1.05] tracking-[-0.035em] sm:text-6xl/[1.02]">
        This page doesn’t exist
      </h1>
      <p className="max-w-md text-lg/[1.6] text-muted-foreground">
        The link may be old or mistyped. Open the home page to see how Ray works.
      </p>
      <LinkButton href="/" size="lg" className="h-11 self-start px-5 text-sm">
        Open the home page
      </LinkButton>
    </main>
  );
}
