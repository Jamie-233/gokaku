import { CheckCircle2 } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { ExamPracticeCard } from "@/components/exams/ExamPracticeCard";
import { Faq } from "@/components/Faq";
import { OfficialSources } from "@/components/OfficialSources";
import { ScoreComparison } from "@/components/scoring/ScoreComparison";
import { ScoringFactsTable } from "@/components/scoring/ScoringFactsTable";
import { EXAM_SCORING, GUIDE_EXAMS, parseGuideExam, type GuideExam } from "@/domain/examScoring";
import { EXAMS } from "@/domain/exams";
import { resolveLocale } from "@/i18n/locale";
import { examHomeHref, examScoringHref } from "@/practice/examContext";
import { breadcrumbList } from "@/seo/breadcrumbs";
import { examScoringFaq } from "@/seo/examScoringFaq";
import { JsonLd } from "@/seo/JsonLd";
import { pageMetadata } from "@/seo/metadata";

export const dynamicParams = false;

export function generateStaticParams() {
  return GUIDE_EXAMS.map((exam) => ({ exam }));
}

async function resolveExam(params: Promise<{ exam: string }>): Promise<GuideExam> {
  return parseGuideExam((await params).exam) ?? notFound();
}

export async function generateMetadata({ params }: PageProps<"/[locale]/[exam]/scoring">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const exam = await resolveExam(params);
  const t = await getTranslations({ locale, namespace: "seo.examScoring" });
  return pageMetadata({
    locale,
    path: examScoringHref(exam),
    title: t(`${exam}.title`),
    description: t(`${exam}.description`),
  });
}

export default async function ExamScoringPage({ params }: PageProps<"/[locale]/[exam]/scoring">) {
  const locale = await resolveLocale(params);
  const exam = await resolveExam(params);
  const [t, scoring, names, nav, faq, faqItems] = await Promise.all([
    getTranslations({ locale, namespace: "examScoring" }),
    getTranslations({ locale, namespace: "scoring" }),
    getTranslations({ locale, namespace: "play.exams" }),
    getTranslations({ locale, namespace: "nav" }),
    getTranslations({ locale, namespace: "faq" }),
    examScoringFaq(locale, exam),
  ]);
  const { facts, example, tables, sources, checkedOn } = EXAM_SCORING[exam];
  const isOpen = EXAMS[exam].status === "live";

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <JsonLd
        data={breadcrumbList(locale, [
          { name: nav("home"), path: "/" },
          ...(isOpen ? [{ name: names(exam), path: examHomeHref(exam) }] : []),
          { name: t(`${exam}.title`), path: examScoringHref(exam) },
        ])}
      />
      <header className="flex flex-col gap-4">
        <h1 className="text-2xl font-extrabold tracking-tight text-balance sm:text-3xl">{t(`${exam}.title`)}</h1>
        <section aria-labelledby="why-title" className="flex flex-col gap-3">
          <h2 id="why-title" className="text-lg font-bold tracking-tight">
            {t(`${exam}.question`, facts)}
          </h2>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{t(`${exam}.answer`, facts)}</p>
          <ScoreComparison
            caption={t(`${exam}.exampleCaption`, facts)}
            rows={example.map(({ label, min, scores }) => ({ key: label, label: t(`labels.${label}`), min, scores }))}
          />
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">{t(`${exam}.exampleNote`, facts)}</p>
        </section>
      </header>

      <section aria-labelledby="rules-title" className="card flex flex-col gap-3 p-5">
        <h2 id="rules-title" className="text-lg font-bold tracking-tight">
          {scoring("rulesTitle")}
        </h2>
        <ul className="flex flex-col gap-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
          {(["rule1", "rule2", "rule3"] as const).map((rule) => (
            <li key={rule} className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden />
              <span>{t(`${exam}.${rule}`, facts)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="format-title" className="flex flex-col gap-4">
        <h2 id="format-title" className="text-lg font-bold tracking-tight">
          {t(`${exam}.formatTitle`)}
        </h2>
        {tables.map((table) => (
          <ScoringFactsTable key={table.key} table={table} />
        ))}
        <p className="text-xs leading-relaxed text-[var(--text-muted)]">{t(`${exam}.formatNote`, facts)}</p>
      </section>

      <ExamPracticeCard exam={exam} />

      <Faq title={faq("title")} items={faqItems} />

      <OfficialSources sources={sources} checkedOn={checkedOn} />
    </div>
  );
}
