import { JsonLd } from "@/seo/JsonLd";
import { pageMetadata } from "@/seo/metadata";
import { BRAND_NAME, OFFICIAL_PROFILES, SITE_NAME, SITE_URL, absoluteUrl } from "@/seo/site";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ArrowDown } from "lucide-react";
import { ExamGuide } from "@/components/home/ExamGuide";
import { Band, Feature, FreeScope, MockVisual, WeakVisual } from "@/components/home/HomeSections";
import { TrialQuestion } from "@/components/home/TrialQuestion";
import { homeExams } from "@/domain/examUi";
import { LANGUAGES } from "@/i18n/languages";
import { resolveLocale } from "@/i18n/locale";
import { getSignedInUser } from "@/server/access";
import { countAllQuestions, loadHomeQuestion } from "@/server/practiceContent";

const TRIAL = {
  toeic: { id: "TOEIC-REA-0004", tag: "TOEIC · Part 5", practice: "/toeic/practice/part-5", weak: "/toeic", mock: "/toeic/mock/toeic-01" },
  jlpt: { id: "N2-GRA-0001", tag: "JLPT N2", practice: "/jlpt/n2/practice/gra", weak: "/jlpt/n2", mock: "/jlpt/n2/mock/n2-01" },
} as const;

export async function generateMetadata({
  params,
}: PageProps<"/[locale]">): Promise<Metadata> {
  const locale = await resolveLocale(params);
  const t = await getTranslations({ locale, namespace: "seo.home" });
  return pageMetadata({
    locale,
    path: "/",
    title: t("title"),
    description: t("description"),
  });
}

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const locale = await resolveLocale(params);
  const { choices, aside, upcoming, focus } = homeExams(locale);
  const show = focus === "toeic" ? TRIAL.toeic : TRIAL.jlpt;
  const showExam = focus === "toeic" ? "toeic" : "jlpt";
  const [seo, t, names, totals, user, trial] = await Promise.all([
    getTranslations({ locale, namespace: "seo.home" }),
    getTranslations({ locale, namespace: "home" }),
    getTranslations({ locale, namespace: "play.exams" }),
    countAllQuestions(),
    getSignedInUser(),
    loadHomeQuestion(show.id),
  ]);
  const chips = [t("chip1"), t("chip2"), t("chip3")];

  return (
    <div className="home-type -mt-6 -mb-16">
      <JsonLd
        data={{
          "@type": "WebSite",
          name: SITE_NAME,
          url: absoluteUrl(locale, "/"),
          inLanguage: LANGUAGES[locale].hreflang,
          publisher: {
            "@type": "Organization",
            name: SITE_NAME,
            alternateName: BRAND_NAME,
            description: seo("organization"),
            url: SITE_URL,
            logo: `${SITE_URL}/icons/icon-512.png`,
            sameAs: [...OFFICIAL_PROFILES],
          },
        }}
      />
      <section className="home-field mx-[calc(50%-50vw)] overflow-x-clip">
        <div className="mx-auto grid max-w-5xl gap-x-12 gap-y-8 px-4 pt-8 pb-12 md:grid-cols-[1.05fr_1fr] md:items-center md:pt-16 md:pb-16">
          <div>
            <p className="text-sm font-extrabold tracking-wide">{t(showExam === "toeic" ? "kickerToeic" : "kickerJlpt")}</p>
            <h1 className="mt-3 text-[2rem] leading-[1.2] font-extrabold whitespace-pre-line md:text-[3rem]">{t("title")}</h1>
            <p className="mt-4 max-w-md leading-relaxed text-pretty md:text-lg">{t("description")}</p>
            <ul className="mt-5 flex flex-wrap gap-2">
              {chips.map((chip) => (
                <li key={chip} className="rounded-full border-2 border-[var(--guide-line)] bg-[var(--surface-card)] px-3 py-1 text-sm font-extrabold text-[var(--text-primary)]">{chip}</li>
              ))}
            </ul>
            <a href="#features" className="pressable mt-6 inline-flex min-h-14 items-center gap-2 rounded-full bg-[var(--field-button)] px-7 text-lg font-bold text-[var(--field-button-text)]">
              {t(showExam === "toeic" ? "heroCtaToeic" : "heroCtaJlpt")}
              <ArrowDown className="size-5" aria-hidden />
            </a>
            <p className="mt-3 text-sm font-semibold">{t(showExam === "toeic" ? "heroSubToeic" : "heroSubJlpt")}</p>
          </div>
          <ExamGuide choices={choices} aside={aside} userId={user?.id ?? null} totals={totals} />
        </div>
      </section>
      <Band id="features">
        <div className="flex flex-col gap-20 md:gap-28">
          {trial && (
            <Feature index={1} title={t("s1Title")} body={t("s1Body")} cta={t("s1Cta")} href={show.practice}>
              <TrialQuestion question={trial} tag={show.tag} practiceHref={show.practice} />
            </Feature>
          )}
          <Feature index={2} flip title={t("s2Title")} body={t(showExam === "toeic" ? "s2BodyToeic" : "s2BodyJlpt")} cta={t("s2Cta")} href={show.weak}>
            <WeakVisual locale={locale} exam={showExam} />
          </Feature>
          <Feature
            index={3}
            title={t(showExam === "toeic" ? "s3TitleToeic" : "s3TitleJlpt")}
            body={t(showExam === "toeic" ? "s3BodyToeic" : "s3BodyJlpt")}
            note={t(showExam === "toeic" ? "s3NoteToeic" : "s3NoteJlpt")}
            cta={t("s3Cta")}
            href={show.mock}
          >
            <MockVisual locale={locale} exam={showExam} />
          </Feature>
        </div>
      </Band>
      <FreeScope
        locale={locale}
        exams={choices}
        upcoming={upcoming.map((exam) => names(exam)).join(locale === "ja" || locale === "zh" ? "・" : ", ")}
        href={locale === "ja" ? "/toeic" : "/#exams"}
      />
    </div>
  );
}
