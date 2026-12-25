import type { Metadata } from "next";
import { ChevronLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { getNow, getTranslations } from "next-intl/server";
import { EmptyState } from "@/components/EmptyState";
import { Faq } from "@/components/Faq";
import { DiagnosticSession } from "@/components/study/DiagnosticSession";
import { parseLevel, SECTIONS, type Section } from "@/domain/jlpt";
import { LANGUAGES } from "@/i18n/languages";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { dailyRounds } from "@/practice/dailySet";
import { SHORT_SET_SIZE } from "@/practice/shortSet";
import { JsonLd } from "@/seo/JsonLd";
import { PRIVATE_PAGE } from "@/seo/metadata";
import { shareImage } from "@/seo/shareImages";
import { SITE_NAME, absoluteUrl } from "@/seo/site";
import { getSignedInUser } from "@/server/access";
import { loadPracticeSet } from "@/server/practiceContent";
import {
  isPublicDiagnosticPage,
  selectDiagnosticPool,
  selectDiagnosticQuestions,
  type DiagnosticQuestion,
} from "@/study/diagnostic";

const PRACTICE_ROUND_CHOICES = 8;

const PUBLIC_DIAGNOSTIC_LOCALES = ["zh", "vi"] as const;

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/jlpt/[level]/diagnostic">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const level = parseLevel((await params).level);
  if (!level || !isPublicDiagnosticPage(level, locale)) return PRIVATE_PAGE;

  const t = await getTranslations({ locale, namespace: "studyLoop" });
  const path = "/jlpt/n2/diagnostic";
  const url = absoluteUrl(locale, path);
  const title = t("diagN2SeoTitle");
  const description = t("diagN2SeoDesc");
  const images = [shareImage(locale, "jlpt")];
  const languages = Object.fromEntries([
    ...PUBLIC_DIAGNOSTIC_LOCALES.map((code) => [LANGUAGES[code].hreflang, absoluteUrl(code, path)]),
    ["x-default", absoluteUrl("zh", path)],
  ]);

  return {
    title: { absolute: title },
    description,
    robots: { index: true, follow: true },
    alternates: { canonical: url, languages },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      url,
      title,
      description,
      locale: LANGUAGES[locale].openGraphLocale,
      images,
    },
    twitter: { card: "summary_large_image", title, description, images },
  };
}

export default async function LevelDiagnosticPage({
  params,
}: PageProps<"/[locale]/jlpt/[level]/diagnostic">) {
  const locale = await resolveLocale(params);
  const level = parseLevel((await params).level);
  if (!level) notFound();

  const [t, levelT, practiceT, faqT, user, now, sets] = await Promise.all([
    getTranslations({ locale, namespace: "studyLoop" }),
    getTranslations({ locale, namespace: "level" }),
    getTranslations({ locale, namespace: "practice" }),
    getTranslations({ locale, namespace: "faq" }),
    getSignedInUser(),
    getNow({ locale }),
    Promise.all(SECTIONS.map(async (section) => [section, await loadPracticeSet({ exam: "jlpt", level, section, questionTypes: null })] as const)),
  ]);

  const bySection: Partial<Record<Section, DiagnosticQuestion[]>> = {};
  const practiceRounds: Partial<Record<Section, string[][]>> = {};
  for (const [section, set] of sets) {
    practiceRounds[section] = dailyRounds(set.questions, SHORT_SET_SIZE, now.getTime(), PRACTICE_ROUND_CHOICES);
    bySection[section] = set.questions
      .filter((question) => question.level === level)
      .map((question) => ({
        id: question.id,
        level,
        section,
        questionType: question.questionType,
        stem: question.stem,
        choices: question.choices,
        passage: question.passage?.body ?? null,
        readingAudioId: section === "REA" ? (question.passage?.id ?? null) : null,
        audioId: question.audioId,
      }));
  }

  const pool = selectDiagnosticPool(bySection, level);
  const picked = selectDiagnosticQuestions(pool, { level, seed: 1 });
  const name = level.toUpperCase();
  const isN2Public = isPublicDiagnosticPage(level, locale);

  if (picked.length === 0) {
    return (
      <EmptyState
        scene="hungry-push"
        title={practiceT("emptyTitle")}
        body={practiceT("emptyBody")}
        action={
          <Link
            href={`/jlpt/${level}/plan`}
            className="pressable pop mt-2 inline-flex h-12 items-center rounded-full bg-brand-500 px-6 font-semibold text-white"
          >
            {practiceT("close")}
          </Link>
        }
      />
    );
  }

  const n2FaqItems =
    level === "n2"
      ? [
          { question: t("diagN2Faq1Q"), answer: t("diagN2Faq1A") },
          { question: t("diagN2Faq2Q"), answer: t("diagN2Faq2A") },
          { question: t("diagN2Faq3Q"), answer: t("diagN2Faq3A") },
          { question: t("diagN2Faq4Q"), answer: t("diagN2Faq4A") },
        ]
      : [];

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      {isN2Public && (
        <JsonLd
          data={{
            "@type": "FAQPage",
            mainEntity: n2FaqItems.map((item) => ({
              "@type": "Question",
              name: item.question,
              acceptedAnswer: { "@type": "Answer", text: item.answer },
            })),
          }}
        />
      )}
      <header className="flex items-start gap-3">
        <Link
          href={`/jlpt/${level}`}
          aria-label={levelT("back")}
          className="pressable mt-1 grid size-10 shrink-0 place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-subtle)]"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            {level === "n2" ? t("diagN2PageTitle") : t("diagPageTitle", { level: name })}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {level === "n2" ? t("diagN2PageDesc") : t("diagPageDesc", { level: name })}
          </p>
        </div>
      </header>

      <DiagnosticSession
        level={level}
        pool={pool}
        initialQuestions={picked}
        practiceRounds={practiceRounds}
        userId={user?.id ?? null}
        showLandingDetails={level === "n2"}
        faq={n2FaqItems.length > 0 ? <Faq title={faqT("title")} items={n2FaqItems} /> : null}
      />
    </div>
  );
}
