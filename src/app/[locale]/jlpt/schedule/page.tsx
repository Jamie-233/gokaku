import { ArrowRight, CalendarDays, Clock, ExternalLink, Globe } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LEVELS } from "@/domain/jlpt";
import { LEVEL_COLORS } from "@/domain/jlptStage";
import {
  JLPT_2026_SESSIONS,
  JLPT_OFFICIAL_SOURCES,
  formatJstDate,
  formatJstMonth,
  isPastJstDate,
  nextUpcomingJlptSession,
} from "@/domain/jlptSchedule";
import { LANGUAGES } from "@/i18n/languages";
import { resolveLocale } from "@/i18n/locale";
import { Link } from "@/i18n/navigation";
import { JsonLd } from "@/seo/JsonLd";
import { pageMetadata } from "@/seo/metadata";
import { absoluteUrl } from "@/seo/site";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/jlpt/schedule">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "seo.schedule" });
  return pageMetadata({
    locale,
    path: "/jlpt/schedule",
    title: t("title"),
    description: t("description"),
  });
}

export default async function JlptSchedulePage({
  params,
}: PageProps<"/[locale]/jlpt/schedule">) {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "schedule" });
  const dateLocale = LANGUAGES[locale].hreflang;
  const upcoming = nextUpcomingJlptSession();

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      {JLPT_2026_SESSIONS.map((session) => (
        <JsonLd
          key={session.id}
          data={{
            "@type": "Event",
            name: `JLPT · ${t(session.messageKey)}`,
            startDate: `${session.examDateIso}T09:00:00+09:00`,
            eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
            url: absoluteUrl(locale, "/jlpt/schedule"),
            inLanguage: LANGUAGES[locale].hreflang,
            organizer: {
              "@type": "Organization",
              name: "JEES / JLPT",
              url: JLPT_OFFICIAL_SOURCES.jlptGlobal,
            },
          }}
        />
      ))}
      <header className="flex flex-col gap-3">
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--highlight-bg)] px-3 py-1 text-xs font-extrabold text-[var(--highlight-text)]">
          <Clock className="size-3.5" aria-hidden />
          {t("timezoneBadge")}
        </span>
        {upcoming && (
          <div className="inline-flex w-fit items-center gap-2 rounded-2xl border border-[var(--border-strong)] bg-[var(--highlight-bg)] px-4 py-2 text-sm font-extrabold text-[var(--highlight-text)]">
            <CalendarDays className="size-4 shrink-0" aria-hidden />
            <span>
              {t("countdown", {
                days: upcoming.daysLeft,
                session: t(upcoming.session.messageKey),
              })}
            </span>
          </div>
        )}
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{t("title")}</h1>
        <p className="text-[var(--text-secondary)]">{t("description")}</p>
      </header>

      <div className="grid gap-4">
        {JLPT_2026_SESSIONS.map((session) => {
          const past = isPastJstDate(session.examDateIso);
          return (
            <section key={session.id} className="card flex flex-col gap-4 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-lg font-extrabold">
                  <CalendarDays className="size-5 text-brand-500" aria-hidden />
                  {t(session.messageKey)}
                </h2>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    past
                      ? "bg-[var(--surface-subtle)] text-[var(--text-muted)]"
                      : "bg-success-500/15 text-success-600 dark:text-success-500"
                  }`}
                >
                  {past ? t("statusCompleted") : t("statusUpcoming")}
                </span>
              </div>

              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
                  <dt className="text-xs font-bold text-[var(--text-muted)]">{t("examDate")}</dt>
                  <dd className="mt-1 font-extrabold">
                    {formatJstDate(session.examDateIso, dateLocale)} (JST)
                  </dd>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
                  <dt className="text-xs font-bold text-[var(--text-muted)]">{t("registration")}</dt>
                  <dd className="mt-1 font-semibold">
                    {formatJstDate(session.registrationStartIso, dateLocale)} –{" "}
                    {formatJstDate(session.registrationEndIso, dateLocale)} {session.registrationEndTimeJst}
                  </dd>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
                  <dt className="text-xs font-bold text-[var(--text-muted)]">{t("results")}</dt>
                  <dd className="mt-1 font-semibold">
                    {formatJstMonth(session.resultsMonthIso, dateLocale)} (JST)
                  </dd>
                </div>
                {session.certificatesMonthIso && (
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3.5">
                    <dt className="text-xs font-bold text-[var(--text-muted)]">{t("certificates")}</dt>
                    <dd className="mt-1 font-semibold">
                      {formatJstMonth(session.certificatesMonthIso, dateLocale)} (JST)
                    </dd>
                  </div>
                )}
              </dl>
            </section>
          );
        })}

        <section className="card flex flex-col gap-3 border-dashed p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold">{t("session2027")}</h2>
            <span className="rounded-full bg-[var(--surface-subtle)] px-3 py-1 text-xs font-bold text-[var(--text-secondary)]">
              {t("statusPending")}
            </span>
          </div>
          <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{t("pendingBody")}</p>
        </section>
      </div>

      <section className="card flex flex-col gap-3 p-5 text-sm text-[var(--text-secondary)]">
        <p className="flex items-start gap-2">
          <Globe className="mt-0.5 size-4 shrink-0 text-brand-500" aria-hidden />
          <span>{t("overseasNote")}</span>
        </p>
        <div className="flex flex-wrap gap-4 pt-1">
          <a
            href={JLPT_OFFICIAL_SOURCES.jees2026}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-brand-500 underline-offset-4 hover:underline"
          >
            <ExternalLink className="size-4" aria-hidden />
            {t("officialJees")}
          </a>
          <a
            href={JLPT_OFFICIAL_SOURCES.jlptGlobal}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-brand-500 underline-offset-4 hover:underline"
          >
            <ExternalLink className="size-4" aria-hidden />
            {t("officialJlpt")}
          </a>
        </div>
      </section>

      <section className="card flex flex-col gap-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-extrabold">{t("quickLevels")}</h2>
          <Link
            href="/jlpt"
            className="inline-flex items-center gap-1 text-xs font-bold text-brand-500 underline-offset-4 hover:underline"
          >
            {t("practiceCta")}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </div>
        <div className="grid grid-cols-5 gap-2">
          {LEVELS.map((level) => (
            <Link
              key={level}
              href={`/jlpt/${level}`}
              className={`pressable pop flex h-12 items-center justify-center rounded-xl border-[length:var(--pop-border-width)] border-[var(--pop-border-color)] font-[family-name:var(--font-heading)] text-base font-extrabold uppercase ${LEVEL_COLORS[level].tile}`}
            >
              {level}
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
