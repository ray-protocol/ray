import type { Question } from "#/lib/content";
import { SITE, pageUrl } from "#/lib/site";

type Page = { readonly path: string; readonly title: string; readonly description: string };

export const pageMeta = ({ path, title, description }: Page) => [
  { title },
  { name: "description", content: description },
  { property: "og:type", content: "website" },
  { property: "og:site_name", content: SITE.name },
  { property: "og:url", content: pageUrl(path) },
  { property: "og:title", content: title },
  { property: "og:description", content: description },
  { property: "og:image", content: SITE.ogImage },
  { property: "og:image:width", content: "1200" },
  { property: "og:image:height", content: "630" },
  { property: "og:image:alt", content: "Ray’s Payments view with agent payments from many chains" },
  { name: "twitter:card", content: "summary_large_image" },
  { name: "twitter:title", content: title },
  { name: "twitter:description", content: description },
  { name: "twitter:image", content: SITE.ogImage },
];

export const canonical = (path: string) => ({ rel: "canonical", href: pageUrl(path) });

const organization = {
  "@type": "Organization",
  "@id": `${SITE.url}/#organization`,
  name: "Ray Protocol",
  url: SITE.url,
  logo: pageUrl("/favicon.png"),
  sameAs: [SITE.github],
};

const website = {
  "@type": "WebSite",
  "@id": `${SITE.url}/#website`,
  name: SITE.name,
  url: SITE.url,
  publisher: { "@id": organization["@id"] },
};

const application = {
  "@type": "SoftwareApplication",
  name: SITE.name,
  url: SITE.url,
  description: SITE.description,
  applicationCategory: "FinanceApplication",
  operatingSystem: "Web",
  license: "https://www.apache.org/licenses/LICENSE-2.0",
  publisher: { "@id": organization["@id"] },
};

const faqPage = (questions: ReadonlyArray<Question>) => ({
  "@type": "FAQPage",
  mainEntity: questions.map(({ question, answer }) => ({
    "@type": "Question",
    name: question,
    acceptedAnswer: { "@type": "Answer", text: answer },
  })),
});

export const homeStructuredData = (questions: ReadonlyArray<Question>) => ({
  type: "application/ld+json",
  children: JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [organization, website, application, faqPage(questions)],
  }),
});
