"use client";

import { useTranslations } from "next-intl";
import { ThemeMenu } from "@/components/ThemeMenu";
import { WasureFace } from "@/components/wasure/WasureFace";
import { EXAM_IDS } from "@/domain/exams";
import { Link } from "@/i18n/navigation";
import { examHomeHref, examPricingHref, examScoringHref } from "@/practice/examContext";
import { useActiveExam } from "@/practice/useActiveExam";

const linkClass = "inline-flex min-h-11 items-center underline-offset-4 hover:text-[var(--text-primary)] hover:underline";

export function SiteFooter() {
  const t = useTranslations("legal.footer");
  const wasure = useTranslations("wasure");
  const labels = useTranslations("examNavigation");
  const examsT = useTranslations("play.exams");
  const exam = useActiveExam();
  const pricingHref = examPricingHref(exam);

  return (
    <footer className="mt-16 flex flex-wrap items-center justify-center gap-x-5 border-t border-[var(--border-nav)] pt-6 text-sm text-[var(--text-muted)]">
      <span className="mb-1 flex w-full items-center justify-center gap-2 font-semibold text-[var(--text-secondary)]">
        <WasureFace mood="happy" className="size-8" />
        {wasure("name")} · {wasure("tagline")}
      </span>
      <span>© gokaku.me</span>
      {exam ? (
        <Link href={examHomeHref(exam)} className={linkClass}>
          {exam === "jlpt" ? t("levels") : examsT(exam)}
        </Link>
      ) : (
        <Link href="/#exams" className={linkClass}>{labels("choose")}</Link>
      )}
      {exam === "jlpt" && (
        <>
          <Link href="/jlpt/textbooks" className={linkClass}>{t("textbooks")}</Link>
          <Link href="/jlpt/schedule" className={linkClass}>{t("schedule")}</Link>
        </>
      )}
      {exam && <Link href={examScoringHref(exam)} className={linkClass}>{t("scoring")}</Link>}
      {pricingHref && <Link href={pricingHref} className={linkClass}>{t("pricing")}</Link>}
      <Link href="/privacy" className={linkClass}>{t("privacy")}</Link>
      <Link href="/terms" className={linkClass}>{t("terms")}</Link>
      <Link href="/tokushoho" className={linkClass}>{t("tokushoho")}</Link>
      <ThemeMenu labelled />
      {!exam && (
        <nav aria-label={t("scoring")} className="flex w-full flex-wrap items-center justify-center gap-x-3">
          <span className="text-xs text-[var(--text-muted)]">{t("scoring")}</span>
          {EXAM_IDS.map((id) => (
            <Link key={id} href={examScoringHref(id)} aria-label={t("examScoring", { exam: examsT(id) })} className={linkClass}>
              {examsT(id)}
            </Link>
          ))}
        </nav>
      )}
      <p className="mt-1 w-full text-center text-xs text-[var(--text-muted)]">{t("trademarkNote")}</p>
    </footer>
  );
}
