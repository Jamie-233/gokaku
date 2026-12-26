import { ArrowRight, BookOpen, ChevronLeft, Info, Lock } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { exampleAudioId } from "@/audio/keys";
import { Markup } from "@/components/Markup";
import { SpeakButton } from "@/components/study/SpeakButton";
import type { LanguageCode } from "@/i18n/languages";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { JsonLd } from "@/seo/JsonLd";
import { pageMetadata } from "@/seo/metadata";
import { absoluteUrl } from "@/seo/site";
import { loadTextbookDetail } from "@/server/studyContent";
import { pickLocalizedText } from "@/study/model";

const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,48}$/;

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/jlpt/textbooks/[slug]">): Promise<Metadata> {
  const locale = (await resolveLocale(params)) as LanguageCode;
  const { slug } = await params;
  if (!SLUG_RE.test(slug)) return {};
  const detail = await loadTextbookDetail(slug);
  if (!detail) return {};
  return pageMetadata({
    locale,
    path: `/jlpt/textbooks/${slug}`,
    title: `${pickLocalizedText(detail.textbook.title, locale)} · gokaku.me`,
    description: pickLocalizedText(detail.textbook.description, locale),
  });
}

export default async function TextbookDetailPage({
  params,
}: PageProps<"/[locale]/jlpt/textbooks/[slug]">) {
  const locale = (await resolveLocale(params)) as LanguageCode;
  const { slug } = await params;
  if (!SLUG_RE.test(slug)) notFound();

  const [t, studyT, navT, jlptT, detail] = await Promise.all([
    getTranslations({ locale, namespace: "textbooks" }),
    getTranslations({ locale, namespace: "study" }),
    getTranslations({ locale, namespace: "nav" }),
    getTranslations({ locale, namespace: "jlpt" }),
    loadTextbookDetail(slug),
  ]);
  if (!detail) notFound();

  const title = pickLocalizedText(detail.textbook.title, locale);
  const levelMatches = detail.textbook.levelRange.match(/n[1-5]/gi) ?? [];
  const matchedLevel = levelMatches.length === 1 ? levelMatches[0].toLowerCase() : null;
  const practiceHref = matchedLevel ? `/jlpt/${matchedLevel}` : "/jlpt";

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <JsonLd
        data={{
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: navT("home"), item: absoluteUrl(locale, "/") },
            { "@type": "ListItem", position: 2, name: jlptT("title"), item: absoluteUrl(locale, "/jlpt") },
            { "@type": "ListItem", position: 3, name: t("title"), item: absoluteUrl(locale, "/jlpt/textbooks") },
            { "@type": "ListItem", position: 4, name: title, item: absoluteUrl(locale, `/jlpt/textbooks/${slug}`) },
          ],
        }}
      />
      <header className="flex items-start gap-3">
        <Link
          href="/jlpt/textbooks"
          aria-label={t("back")}
          className="pressable mt-1 grid size-10 shrink-0 place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-subtle)]"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </Link>
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              {title}
            </h1>
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2.5 py-0.5 text-xs font-bold">
              {detail.textbook.levelRange}
            </span>
          </div>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {pickLocalizedText(detail.textbook.description, locale)}
          </p>
        </div>
      </header>

      {detail.lessons.length === 0 ? (
        <p className="card p-8 text-center text-sm text-[var(--text-secondary)]">{t("emptyLesson")}</p>
      ) : (
        <div className="flex flex-col gap-6">
          {detail.lessons.map((lesson) => (
            <section key={lesson.lessonNo} className="card flex flex-col gap-4 p-5">
              <h2 className="flex items-center gap-2 text-lg font-extrabold">
                <BookOpen className="size-5 text-brand-500" aria-hidden />
                {t("lessonTitle", { lesson: lesson.lessonNo })}
              </h2>

              {lesson.vocab.length > 0 && (
                <div className="flex flex-col gap-3">
                  <h3 className="text-xs font-extrabold tracking-wide text-[var(--text-muted)]">
                    {t("vocabCount", { count: lesson.vocab.length })}
                  </h3>
                  <ul className="flex flex-col gap-3">
                    {lesson.vocab.map((word) => (
                      <li
                        key={word.id}
                        className="flex flex-col gap-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4"
                      >
                        <div className="flex items-start gap-3">
                          <SpeakButton
                            audioId={word.audioId ?? word.id}
                            fallbackText={word.reading || word.word}
                            label={studyT("listenWord")}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline gap-2">
                              <span lang="ja" className="text-lg font-extrabold">
                                {word.word}
                              </span>
                              {word.reading && (
                                <span lang="ja" className="text-xs font-semibold text-[var(--text-muted)]">
                                  {word.reading}
                                </span>
                              )}
                              {word.partOfSpeech && (
                                <span lang="ja" className="rounded-md bg-[var(--surface-card)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                                  {word.partOfSpeech}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 text-sm font-bold">{pickLocalizedText(word.meaning, locale)}</p>
                            {pickLocalizedText(word.usageNotes, locale) && (
                              <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                                {pickLocalizedText(word.usageNotes, locale)}
                              </p>
                            )}
                          </div>
                        </div>
                        {word.examples[0] && (
                          <div className="flex items-start gap-2.5 rounded-xl bg-[var(--surface-card)] p-3 text-sm">
                            <SpeakButton
                              audioId={exampleAudioId(word.id, 0)}
                              fallbackText={word.examples[0].ja}
                              label={studyT("listenExample")}
                              size="sm"
                            />
                            <div className="min-w-0 flex-1">
                              <Markup text={word.examples[0].ja} className="block font-medium" />
                              {pickLocalizedText(word.examples[0].translations, locale) && (
                                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                                  {pickLocalizedText(word.examples[0].translations, locale)}
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {lesson.grammar.length > 0 && (
                <div className="flex flex-col gap-3">
                  <h3 className="text-xs font-extrabold tracking-wide text-[var(--text-muted)]">
                    {t("grammarCount", { count: lesson.grammar.length })}
                  </h3>
                  <ul className="flex flex-col gap-3">
                    {lesson.grammar.map((gram) => (
                      <li
                        key={gram.id}
                        className="flex flex-col gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4"
                      >
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span lang="ja" className="text-lg font-extrabold">
                            {gram.pattern}
                          </span>
                          {gram.connection && (
                            <span lang="ja" className="rounded-md bg-[var(--surface-card)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
                              {gram.connection}
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-bold">{pickLocalizedText(gram.meaning, locale)}</p>
                        {pickLocalizedText(gram.usageNotes, locale) && (
                          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                            {pickLocalizedText(gram.usageNotes, locale)}
                          </p>
                        )}
                        {gram.examples[0] && (
                          <div className="flex items-start gap-2.5 rounded-xl bg-[var(--surface-card)] p-3 text-sm">
                            <SpeakButton
                              audioId={exampleAudioId(gram.id, 0)}
                              fallbackText={gram.examples[0].ja}
                              label={studyT("listenExample")}
                              size="sm"
                            />
                            <div className="min-w-0 flex-1">
                              <Markup text={gram.examples[0].ja} className="block font-medium" />
                              {pickLocalizedText(gram.examples[0].translations, locale) && (
                                <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                                  {pickLocalizedText(gram.examples[0].translations, locale)}
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      {detail.lockedCount > 0 && (
        <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl border border-[var(--border-strong)] bg-[var(--highlight-bg)] text-[var(--highlight-text)]">
              <Lock className="size-5" aria-hidden />
            </span>
            <p className="text-sm font-medium text-[var(--text-secondary)]">
              {studyT("lockedBanner", { count: detail.lockedCount })}
            </p>
          </div>
          <Link
            href="/pricing"
            className="pressable pop inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-brand-500 px-4 text-sm font-bold text-white sm:ms-auto"
          >
            {studyT("unlockCta")}
          </Link>
        </div>
      )}

      <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <p className="text-sm font-semibold text-[var(--text-primary)]">
          {matchedLevel ? jlptT("level", { level: matchedLevel.toUpperCase() }) : jlptT("title")}
        </p>
        <Link
          href={practiceHref}
          className="pressable pop inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-500 px-4 text-sm font-bold text-white sm:ms-auto"
        >
          {studyT("practiceLevelCta", {
            level: matchedLevel ? matchedLevel.toUpperCase() : "JLPT",
          })}
          <ArrowRight className="size-4" aria-hidden />
        </Link>
      </div>

      <p className="flex items-start gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-4 text-xs leading-relaxed text-[var(--text-muted)]">
        <Info className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden />
        <span>{t("disclaimer")}</span>
      </p>
    </div>
  );
}
