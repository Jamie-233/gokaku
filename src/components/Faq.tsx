import type { OfficialSource } from "@/domain/examScoring";
import { JsonLd } from "@/seo/JsonLd";
import { OfficialSourceLink } from "./OfficialSourceLink";

export type FaqItem = { question: string; answer: string; sources?: readonly OfficialSource[] };

export function Faq({ title, items }: { title: string; items: readonly FaqItem[] }) {
  return (
    <section aria-labelledby="faq-title" className="flex flex-col gap-4">
      <JsonLd
        data={{
          "@type": "FAQPage",
          mainEntity: items.map((item) => ({
            "@type": "Question",
            name: item.question,
            acceptedAnswer: { "@type": "Answer", text: item.answer },
          })),
        }}
      />
      <h2 id="faq-title" className="text-lg font-bold tracking-tight">
        {title}
      </h2>
      <dl className="card divide-y divide-[var(--border-nav)]">
        {items.map((item) => (
          <div key={item.question} className="flex flex-col gap-1.5 p-4">
            <dt className="font-semibold text-[var(--text-primary)]">{item.question}</dt>
            <dd className="text-sm leading-relaxed text-[var(--text-secondary)]">{item.answer}</dd>
            {item.sources?.map((source) => (
              <dd key={source.url}>
                <OfficialSourceLink {...source} compact />
              </dd>
            ))}
          </div>
        ))}
      </dl>
    </section>
  );
}
