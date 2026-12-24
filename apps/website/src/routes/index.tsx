import { createFileRoute } from "@tanstack/react-router";
import { Closing } from "#/components/closing";
import { Coverage } from "#/components/coverage";
import { Hero } from "#/components/hero";
import { HowItWorks } from "#/components/how-it-works";
import { Moments } from "#/components/moments";
import { Questions } from "#/components/questions";
import { Sdk } from "#/components/sdk";
import { SiteHeader } from "#/components/site-header";
import { QUESTIONS } from "#/lib/content";
import { canonical, homeStructuredData, pageMeta } from "#/lib/seo";
import { SITE } from "#/lib/site";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      ...pageMeta({ path: "/", title: SITE.title, description: SITE.description }),
      { name: "robots", content: "index, follow, max-image-preview:large" },
    ],
    links: [canonical("/")],
    scripts: [homeStructuredData(QUESTIONS)],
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
        <Questions />
      </main>
      <Closing />
      <Moments />
    </>
  );
}
