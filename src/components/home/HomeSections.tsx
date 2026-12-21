import { ArrowUp, Check } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { WasureArt, type WasureScene } from "@/components/wasure/WasureArt";
import type { ExamId } from "@/domain/exams";
import { LANGUAGES, LANGUAGE_CODES, type LanguageCode } from "@/i18n/languages";
import { Link } from "@/i18n/navigation";
import { TOEIC_PART_NUMBERS } from "@/domain/toeic";
import { LEVELS } from "@/domain/jlpt";

export function Band({ id, tone = "", children }: { id?: string; tone?: string; children: ReactNode }) {
  return (
    <section id={id} className={`mx-[calc(50%-50vw)] scroll-mt-16 ${tone}`}>
      <div className="mx-auto max-w-5xl px-4 py-16 md:py-24">{children}</div>
    </section>
  );
}

const heading = "text-[1.75rem] leading-[1.3] font-extrabold text-balance whitespace-pre-line md:text-[2.5rem]";

const STAGES: readonly { scene: WasureScene; key: "h4" | "d1" | "d3" | "d7" }[] = [
  { scene: "body-fat", key: "h4" },
  { scene: "body-normal", key: "d1" },
  { scene: "body-thin", key: "d3" },
  { scene: "passed", key: "d7" },
];

export async function ReviewStory({ locale }: { locale: LanguageCode }) {
  const t = await getTranslations({ locale, namespace: "home" });
  return (
    <Band id="features">
      <div className="max-w-2xl">
        <h2 className={heading}>{t("loopTitle")}</h2>
        <p className="mt-4 leading-relaxed text-[var(--text-secondary)] md:text-lg">{t("loopBody")}</p>
      </div>
      <ol className="mt-10 grid grid-cols-2 gap-x-4 gap-y-10 md:mt-14 md:grid-cols-4">
        {STAGES.map(({ scene, key }) => (
          <li key={key} className="flex flex-col items-center text-center">
            <WasureArt scene={scene} className="h-32 w-full object-contain object-bottom md:h-48" />
            <span className="mt-4 w-full border-t-2 border-[var(--text-primary)] pt-3 text-lg font-extrabold">{t(`stages.${key}`)}</span>
            <span className="mt-1 text-sm text-[var(--text-secondary)]">{t(`stageNotes.${key}`)}</span>
          </li>
        ))}
      </ol>
    </Band>
  );
}

function Feature({ title, body, children }: { title: string; body: string; children: ReactNode }) {
  return (
    <div className="grid gap-6 border-t-2 border-[var(--text-primary)] py-10 md:grid-cols-2 md:items-center md:gap-16 md:py-14">
      <div>
        <h3 className="text-2xl leading-snug font-extrabold md:text-3xl">{title}</h3>
        <p className="mt-3 leading-relaxed text-[var(--text-secondary)] md:text-lg">{body}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export async function Features({ locale, exams }: { locale: LanguageCode; exams: readonly ExamId[] }) {
  const t = await getTranslations({ locale, namespace: "home" });
  const languages = [locale, ...LANGUAGE_CODES.filter((code) => code !== locale)];
  const right = await Promise.all(
    languages.map(async (code) => ({ code, text: (await getTranslations({ locale: code, namespace: "practice" }))("correctTitle") })),
  );
  const withJlpt = exams.includes("jlpt");
  return (
    <Band tone="bg-[var(--surface-card)]">
      <h2 className={`${heading} mb-10 md:mb-14`}>{t("featuresTitle")}</h2>
      <Feature title={t("explainTitle")} body={t("explainBody")}>
        <ul className="flex flex-col gap-2.5">
          {right.map(({ code, text }, index) => (
            <li key={code} className={`flex items-baseline justify-between gap-4 ${index === 0 ? "text-2xl font-extrabold md:text-3xl" : "text-lg font-semibold text-[var(--text-secondary)]"}`}>
              <span lang={LANGUAGES[code].hreflang}>{text}</span>
              <span lang={LANGUAGES[code].hreflang} className="text-sm font-medium text-[var(--text-secondary)]">{LANGUAGES[code].nativeName}</span>
            </li>
          ))}
        </ul>
      </Feature>
      <Feature title={t("mockTitle")} body={t(withJlpt ? "mockBodyAll" : "mockBody")}>
        <dl className="flex flex-wrap gap-x-10 gap-y-6 font-extrabold tabular-nums">
          {([["200", "unitQuestions"], ["120", "unitMinutes"]] as const).map(([value, unit]) => (
            <div key={unit} className="flex flex-col-reverse">
              <dt className="mt-2 text-lg leading-none">{t(unit)}</dt>
              <dd className="font-heading text-7xl leading-none text-brand-600 lg:text-8xl dark:text-brand-400">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-sm text-[var(--text-secondary)]">TOEIC Listening &amp; Reading</p>
      </Feature>
      <Feature title={t("focusTitle")} body={t(withJlpt ? "focusBodyAll" : "focusBody")}>
        <div className="flex flex-col gap-5">
          <nav aria-label="TOEIC">
            <p className="mb-2 text-sm font-bold">TOEIC</p>
            <ul className="flex flex-wrap gap-2">
              {TOEIC_PART_NUMBERS.map((part) => (
                <li key={part}>
                  <Link href={`/toeic/practice/part-${part}`} className="grid h-11 place-items-center rounded-full border-2 border-[var(--guide-line)] px-3.5 text-sm font-bold hover:bg-[var(--highlight-bg)]">Part {part}</Link>
                </li>
              ))}
            </ul>
          </nav>
          {withJlpt && (
            <nav aria-label="JLPT">
              <p className="mb-2 text-sm font-bold">JLPT</p>
              <ul className="flex flex-wrap gap-2">
                {LEVELS.map((level) => (
                  <li key={level}>
                    <Link href={`/jlpt/${level}`} className="grid h-11 place-items-center rounded-full border-2 border-[var(--guide-line)] px-4 text-sm font-bold hover:bg-[var(--highlight-bg)]">{level.toUpperCase()}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
      </Feature>
    </Band>
  );
}

function Included({ items }: { items: readonly string[] }) {
  return (
    <ul className="mt-5 flex flex-col gap-3">
      {items.map((item) => (
        <li key={item} className="flex gap-3 leading-relaxed">
          <Check className="mt-1 size-5 shrink-0 text-brand-600 dark:text-brand-400" strokeWidth={3} aria-hidden />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export async function Pricing({ locale, exams }: { locale: LanguageCode; exams: readonly ExamId[] }) {
  const t = await getTranslations({ locale, namespace: "home" });
  const list = (key: "jlptFree" | "toeicFree") => t(key).split("\n");
  const withJlpt = exams.includes("jlpt");
  return (
    <Band id="pricing">
      <h2 className={heading}>{t(withJlpt ? "priceTitleAll" : "priceTitle")}</h2>
      <div className={`mt-8 grid gap-12 md:mt-12 md:gap-16 ${withJlpt ? "md:grid-cols-2" : ""}`}>
        {withJlpt && (
          <div>
            <h3 className="text-2xl font-extrabold">JLPT</h3>
            <Included items={list("jlptFree")} />
            <p className="mt-6 border-t border-[var(--border-strong)] pt-5 leading-relaxed text-[var(--text-secondary)]">{t("jlptPass")}</p>
            <Link href="/pricing?exam=jlpt" className="mt-1 inline-flex min-h-11 items-center font-bold underline decoration-brand-500 decoration-2 underline-offset-4">{t("seePricing")}</Link>
          </div>
        )}
        <div>
          {withJlpt && <h3 className="text-2xl font-extrabold">TOEIC</h3>}
          <Included items={list("toeicFree")} />
        </div>
      </div>
    </Band>
  );
}

export async function Questions({ locale, exams }: { locale: LanguageCode; exams: readonly ExamId[] }) {
  const t = await getTranslations({ locale, namespace: "home" });
  const faq = await getTranslations({ locale, namespace: "faq" });
  const withJlpt = exams.includes("jlpt");
  const items = [
    [t("faqAccountQ"), t("faqAccountA")],
    [t("faqScoreQ"), t(withJlpt ? "faqScoreAll" : "faqScoreA")],
    [t("faqManyQ"), t("faqManyA")],
  ];
  return (
    <Band id="faq" tone="bg-[var(--surface-card)]">
      <div className="grid gap-8 md:grid-cols-[1fr_2fr] md:gap-16">
        <h2 className={heading}>{faq("title")}</h2>
        <dl className="divide-y divide-[var(--border-strong)] border-y border-[var(--border-strong)]">
          {items.map(([question, answer]) => (
            <div key={question} className="py-5">
              <dt className="text-lg font-extrabold">{question}</dt>
              <dd className="mt-2 leading-relaxed text-[var(--text-secondary)]">{answer}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Band>
  );
}

export async function Closing({ locale }: { locale: LanguageCode }) {
  const t = await getTranslations({ locale, namespace: "home" });
  return (
    <Band tone="home-field">
      <div className="grid items-center gap-8 md:grid-cols-2">
        <div>
          <h2 className={heading}>{t("closingTitle")}</h2>
          <a href="#exams" className="pressable mt-7 inline-flex min-h-14 items-center gap-3 rounded-full bg-[var(--field-button)] px-7 text-lg font-bold text-[var(--field-button-text)]">
            {t("closingCta")}
            <ArrowUp className="size-5" aria-hidden />
          </a>
        </div>
        <WasureArt scene="passed" className="mx-auto w-full max-w-sm" />
      </div>
    </Band>
  );
}
