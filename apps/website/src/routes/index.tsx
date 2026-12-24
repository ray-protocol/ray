import { createFileRoute } from "@tanstack/react-router";
import { Coverage } from "#/components/coverage";
import { Hero } from "#/components/hero";
import { HowItWorks } from "#/components/how-it-works";
import { Sdk } from "#/components/sdk";
import { SiteFooter } from "#/components/site-footer";
import { SiteHeader } from "#/components/site-header";
import { canonical, homeStructuredData, pageMeta } from "#/lib/seo";
import { SITE } from "#/lib/site";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      ...pageMeta({ path: "/", title: SITE.title, description: SITE.description }),
      { name: "robots", content: "index, follow, max-image-preview:large" },
    ],
    links: [canonical("/")],
    scripts: [homeStructuredData()],
  }),
  component: Home,
});

function Home() {
  return (
    <>
      <SiteHeader />
      <main id="main">
        <Hero />
        <HowItWorks />
        <Sdk />
        <Coverage />
      </main>
      <SiteFooter />
    </>
  );
}
