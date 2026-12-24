import { PaymentsDemo } from "#/components/demos/payments-demo";
import { LinkButton } from "#/components/link-button";
import { SITE } from "#/lib/site";

export function Hero() {
  return (
    <section id="top" className="hero section" style={{ "--h": 0 }} data-enter="">
      <div className="wrap h-full">
        <div className="hero-text flex h-full flex-col gap-10">
          <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex max-w-4xl flex-col gap-5">
              <h1 className="text-[40px]/[1.04] font-medium tracking-[-0.035em] text-balance sm:text-[56px]/[1.02] xl:text-[64px]/[1.02]">
                Accept agentic payments on any chain
              </h1>
              <p className="max-w-2xl text-lg/7 text-muted-foreground sm:text-xl/8">
                Reach agents wherever they pay, and keep the money on Stellar.
              </p>
            </div>
            <div className="flex shrink-0 flex-col gap-3 sm:flex-row">
              <LinkButton href={SITE.app} size="lg" className="h-11 px-5 text-sm">
                Go to dashboard
              </LinkButton>
              <LinkButton
                href={SITE.docs}
                variant="outline"
                size="lg"
                className="h-11 px-5 text-sm"
              >
                Read the docs
              </LinkButton>
            </div>
          </div>
          <div className="hero__art relative min-h-0 flex-1" data-ui="">
            <PaymentsDemo />
          </div>
        </div>
      </div>
    </section>
  );
}
