import { PlusIcon } from "@phosphor-icons/react/dist/ssr";
import { LinkButton } from "#/components/link-button";
import { QUESTIONS } from "#/lib/content";
import { SITE } from "#/lib/site";

const ALL_QUESTIONS = `${SITE.docs}/reference/faq`;

export function Questions() {
  return (
    <section id="questions" className="section" style={{ "--h": 1 }}>
      <div className="wrap grid h-full content-start gap-8 lg:grid-cols-12 lg:gap-6">
        <div className="flex flex-col gap-4 lg:col-span-5">
          <h2 className="text-[32px]/[1.1] tracking-[-0.03em] sm:text-5xl/[1.05]">Questions</h2>
          <LinkButton
            href={ALL_QUESTIONS}
            variant="outline"
            size="lg"
            className="h-11 self-start px-5 text-sm"
          >
            Read all questions
          </LinkButton>
        </div>
        <div className="faq flex flex-col lg:hidden">
          {QUESTIONS.map(({ question, answer }, index) => (
            <details key={question} name="questions" open={index < 2} className="group">
              <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 text-base font-medium tracking-tight">
                {question}
                <PlusIcon className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-45" />
              </summary>
              <p className="pb-4 pr-8 text-base/6 text-muted-foreground">{answer}</p>
            </details>
          ))}
        </div>
        <dl className="hidden flex-col lg:col-span-6 lg:col-start-7 lg:flex">
          {QUESTIONS.map(({ question, answer }) => (
            <div
              key={question}
              className="flex flex-col gap-2 border-b border-border py-7 first:pt-1 xl:py-9"
            >
              <dt className="text-xl/7 font-medium tracking-tight">{question}</dt>
              <dd className="max-w-xl text-base/6 text-muted-foreground">{answer}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
