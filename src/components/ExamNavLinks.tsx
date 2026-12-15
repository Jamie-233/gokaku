"use client";

import { Crown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { EXAMS } from "@/domain/exams";
import { Link, usePathname } from "@/i18n/navigation";
import { examFromPathname, examHomeHref, examMistakesHref, examPricingHref, examStatsHref, saveActiveExam } from "@/practice/examContext";
import { NavLink } from "./NavLink";

export function ExamNavLinks() {
  const t = useTranslations("nav");
  const examsT = useTranslations("play.exams");
  const pathname = usePathname();
  const exam = examFromPathname(pathname);

  useEffect(() => {
    if (exam) saveActiveExam(exam);
  }, [exam]);

  const showMobilePricing = !exam || EXAMS[exam].pricing === "paid";
  const pricingHref = exam && EXAMS[exam].pricing === "paid" ? examPricingHref(exam) : "/pricing";

  return (
    <>
      <nav aria-label={t("main")} className="hidden items-center gap-1 md:flex">
        {exam && (
          <>
            <NavLink
              href={examHomeHref(exam)}
              label={examsT(exam)}
              icon="levels"
              variant="top"
              excludePrefixes={[examMistakesHref(exam), examStatsHref(exam)]}
            />
            <NavLink href={examMistakesHref(exam)} label={t("mistakes")} icon="mistakes" variant="top" />
            <NavLink href={examStatsHref(exam)} label={t("stats")} icon="stats" variant="top" />
          </>
        )}
        <NavLink href={pricingHref} label={t("pricing")} icon="pricing" variant="top" />
      </nav>
      {showMobilePricing && (
        <Link
          href={pricingHref}
          aria-label={t("pricing")}
          className="pressable inline-flex h-8 shrink-0 items-center gap-1 rounded-xl px-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] sm:h-9 sm:px-2.5 md:hidden"
        >
          <Crown className="size-3.5 shrink-0 sm:size-4" aria-hidden />
          <span>{t("pricing")}</span>
        </Link>
      )}
    </>
  );
}
