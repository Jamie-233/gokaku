import { ArrowRight, Check, NotebookPen } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { WasureFace } from "@/components/wasure/WasureFace";
import type { ExamId } from "@/domain/exams";
import { EXAM_STRUCTURE } from "@/domain/jlptExam";
import { TOEIC_EXAM_STRUCTURE } from "@/domain/toeic";
import type { LanguageCode } from "@/i18n/languages";
import { Link } from "@/i18n/navigation";

export function Band({ id, tone = "", children }: { id?: string; tone?: string; children: ReactNode }) {
  return (
    <section id={id} className={`mx-[calc(50%-50vw)] scroll-mt-16 ${tone}`}>
      <div className="mx-auto max-w-5xl px-4 py-16 md:py-24">{children}</div>
    </section>
  );
}

const heading = "text-[1.75rem] leading-[1.3] font-extrabold text-balance whitespace-pre-line md:text-[2rem]";

export function Feature({ index, title, body, note, cta, href, flip = false, children }: {
  index: number;
  title: string;
  body: string;
  note?: string;
  cta: string;
  href: string;
  flip?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`flex flex-col gap-8 md:items-center md:gap-14 ${flip ? "md:flex-row-reverse" : "md:flex-row"}`}>
      <div className="md:w-[24rem] md:shrink-0">
        <p className="text-sm font-extrabold text-brand-700 dark:text-brand-300">{String(index).padStart(2, "0")}</p>
        <h2 className={`mt-2 ${heading}`}>{title}</h2>
        <p className="mt-4 leading-relaxed text-[var(--text-secondary)] md:text-lg">{body}</p>
        {note && <p className="mt-4 border-s-4 border-[var(--border-strong)] ps-3 text-sm leading-relaxed text-[var(--text-secondary)]">{note}</p>}
        <Link href={href} className="pressable pop mt-6 inline-flex min-h-12 items-center gap-2 rounded-full bg-brand-600 px-6 font-bold text-white">
          {cta}
          <ArrowRight className="size-5" aria-hidden />
        </Link>
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

async function Browser({ locale, path, label, badge, children }: { locale: LanguageCode; path: string; label: string; badge?: ReactNode; children: ReactNode }) {
  const nav = await getTranslations({ locale, namespace: "nav" });
  return (
    <div aria-label={label} role="img" className="relative overflow-hidden rounded-2xl border-2 border-[var(--text-primary)] bg-[var(--surface-page)] shadow-[0_30px_60px_-30px_rgba(26,33,48,0.5)]">
      <div className="flex h-9 items-center gap-1.5 border-b-2 border-[var(--text-primary)] bg-[var(--surface-subtle)] px-3" aria-hidden>
        {["#ff6058", "#ffbd2e", "#28c840"].map((color) => <span key={color} className="size-2.5 rounded-full" style={{ background: color }} />)}
        <span className="ms-3 flex h-6 min-w-0 flex-1 items-center truncate rounded-md bg-[var(--surface-card)] px-3 text-[11px] text-[var(--text-secondary)]">
          gokaku.me{locale === "en" ? "" : `/${locale}`}/{path}
        </span>
      </div>
      <div className="flex h-10 items-center justify-between border-b border-[var(--border-subtle)] px-5 text-xs font-semibold" aria-hidden>
        <span className="inline-flex items-center gap-1.5 font-heading font-extrabold">
          <WasureFace legs={false} className="size-5" />
          gokaku<span className="text-brand-600">.me</span>
        </span>
        <span className="flex items-center gap-4 text-[var(--text-secondary)]">
          {badge}
          <span>{nav("stats")}</span>
          <span>{nav("account")}</span>
        </span>
      </div>
      <div aria-hidden className="p-5 sm:p-6">{children}</div>
      <span className="absolute end-3 bottom-2 rounded bg-[var(--surface-card)] px-1.5 text-[11px] text-[var(--text-secondary)]" aria-hidden>{label}</span>
    </div>
  );
}

const TOEIC_SAMPLE: readonly [number, number][] = [[1, 83], [2, 71], [3, 66], [5, 48], [6, 62], [7, 58]];
const JLPT_SAMPLE: readonly [string, number][] = [["VOC", 78], ["GRA", 52], ["REA", 61], ["LIS", 69]];

export async function WeakVisual({ locale, exam }: { locale: LanguageCode; exam: ExamId }) {
  const t = await getTranslations({ locale, namespace: "home" });
  const toeic = await getTranslations({ locale, namespace: "toeic" });
  const sections = await getTranslations({ locale, namespace: "sections" });
  const nav = await getTranslations({ locale, namespace: "nav" });
  const rows = exam === "toeic"
    ? TOEIC_SAMPLE.map(([part, value]) => [toeic(`parts.${part as 1}.name`), value] as const)
    : JLPT_SAMPLE.map(([section, value]) => [`N2 · ${sections(`${section as "VOC"}.name`)}`, value] as const);
  const weakest = Math.min(...rows.map(([, value]) => value));
  return (
    <Browser
      locale={locale}
      path={exam === "toeic" ? "toeic/stats" : "jlpt/stats"}
      label={t("sampleScreen")}
      badge={<span className="inline-flex items-center gap-1 rounded-full bg-[var(--highlight-bg)] px-2 py-0.5 font-bold text-[var(--highlight-text)]"><NotebookPen className="size-3.5" />{nav("mistakes")}</span>}
    >
      <div className="grid gap-5 sm:grid-cols-[1.2fr_1fr]">
        <div>
          <p className="mb-2 text-xs font-bold text-[var(--text-secondary)]">{t(exam === "toeic" ? "byPart" : "bySection")}</p>
          <ul className="flex flex-col gap-2">
            {rows.map(([name, value]) => (
              <li key={name} className={`grid grid-cols-[minmax(0,9rem)_1fr_2.5rem] items-center gap-2 text-xs font-bold ${value === weakest ? "text-amber-700 dark:text-amber-300" : ""}`}>
                <span className="truncate">{name}</span>
                <span className="h-2.5 overflow-hidden rounded-full bg-[var(--surface-hover)]">
                  <span className={`block h-full rounded-full ${value === weakest ? "bg-amber-500" : "bg-[var(--text-primary)]"}`} style={{ width: `${value}%` }} />
                </span>
                <span className="text-end tabular-nums">{value}%</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col gap-3">
          <div className="home-field rounded-2xl p-4">
            <p className="text-[11px] font-bold">{t("weakest")}</p>
            <p className="mt-0.5 text-lg leading-snug font-extrabold">{t(exam === "toeic" ? "weakSetToeic" : "weakSetJlpt")}</p>
            <span className="mt-2 inline-flex h-9 items-center rounded-full bg-[var(--field-button)] px-4 text-sm font-bold text-[var(--field-button-text)]">{t("start")}</span>
          </div>
          <p className="rounded-2xl border-2 border-[var(--border-subtle)] bg-[var(--surface-card)] p-3 text-xs leading-relaxed">{t("masteredNote")}</p>
        </div>
      </div>
    </Browser>
  );
}

export async function MockVisual({ locale, exam }: { locale: LanguageCode; exam: ExamId }) {
  const t = await getTranslations({ locale, namespace: "home" });
  const toeic = exam === "toeic";
  const total = toeic ? 200 : 107;
  const done = toeic ? 57 : 31;
  const parts = toeic
    ? TOEIC_EXAM_STRUCTURE.map((part) => `${part.officialName} ${part.minutes}`)
    : EXAM_STRUCTURE.n2.map((part) => `${part.officialName} ${part.minutes}`);
  const choices = toeic ? ["at", "on", "in", "by"] : ["おだやか", "ゆるやか", "なだらか", "すこやか"];
  return (
    <Browser locale={locale} path={toeic ? "toeic/mock/toeic-01" : "jlpt/n2/mock/n2-01"} label={t("sampleScreen")}>
      <div className="grid gap-5 sm:grid-cols-[1fr_11rem]">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex items-center justify-between gap-2 text-xs font-bold">
            <span className="truncate">{t(toeic ? "mockNameToeic" : "mockNameJlpt")}</span>
            <span className="shrink-0">{t("timeLeft")} <span className="text-xl tabular-nums">{toeic ? "1:21:08" : "1:12:40"}</span></span>
          </div>
          <p lang={toeic ? "en" : "ja"} className="text-base leading-relaxed">
            {toeic ? "58. The new hiring policy will take effect _______ the beginning of next quarter." : "1. この地域には緩やかな坂が多い。"}
          </p>
          <ul className="grid gap-2">
            {choices.map((choice, index) => (
              <li key={choice} lang={toeic ? "en" : "ja"} className="flex min-h-10 items-center gap-2 rounded-xl border-2 border-[var(--choice-border)] bg-[var(--choice-bg)] px-3 text-sm font-semibold">
                <span className="grid size-6 place-items-center rounded-md bg-[var(--choice-badge-bg)] text-xs font-extrabold">{toeic ? "ABCD"[index] : index + 1}</span>
                {choice}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <p className="mb-2 text-xs font-bold">{t("answered", { done, total })}</p>
          <div className={`grid gap-[3px] ${toeic ? "grid-cols-10" : "grid-cols-8"}`}>
            {Array.from({ length: total }, (_, index) => (
              <span key={index} className={`h-3 rounded-[3px] ${index < done ? "bg-[var(--text-primary)]" : "bg-[var(--surface-hover)]"}`} />
            ))}
          </div>
          <ul className="mt-3 flex flex-col gap-1 text-[11px] leading-snug text-[var(--text-secondary)]">
            {parts.map((part) => <li key={part} lang="ja">{part}{t("minutesUnit")}</li>)}
          </ul>
        </div>
      </div>
    </Browser>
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

export async function FreeScope({ locale, exams, upcoming, href }: { locale: LanguageCode; exams: readonly ExamId[]; upcoming: string; href: string }) {
  const t = await getTranslations({ locale, namespace: "home" });
  const list = (key: "jlptFree" | "toeicFree") => t(key).split("\n");
  const withJlpt = exams.includes("jlpt");
  return (
    <Band id="pricing" tone="bg-[var(--surface-card)]">
      <h2 className={heading}>{t(withJlpt ? "priceTitleAll" : "priceTitle")}</h2>
      <div className={`mt-8 grid gap-12 md:mt-10 md:gap-16 ${withJlpt ? "md:grid-cols-2" : "md:grid-cols-2"}`}>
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
      <Link href={href} className="pressable mt-10 inline-flex min-h-14 items-center gap-2 rounded-full bg-[var(--field-button)] px-7 text-lg font-bold text-[var(--field-button-text)]">
        {t("freeCta")}
        <ArrowRight className="size-5" aria-hidden />
      </Link>
      {upcoming && <p className="mt-8 text-sm text-[var(--text-secondary)]">{t("upcoming", { exams: upcoming })}</p>}
    </Band>
  );
}
