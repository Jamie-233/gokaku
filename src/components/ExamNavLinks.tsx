"use client";

import { ArrowLeftRight, Crown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import {
  EXAM_LIST_HREF,
  TODAY_HREF,
  examFromPathname,
  examHomeHref,
  examMistakesHref,
  examPricingHref,
  examStatsHref,
  mistakesEntryHref,
  saveActiveExam,
} from "@/practice/examContext";
import { useActiveExam } from "@/practice/useActiveExam";
import { NavLink } from "./NavLink";

export function ExamNavLinks() {
  const t = useTranslations("nav");
  const labels = useTranslations("examNavigation");
  const examsT = useTranslations("play.exams");
  const pathname = usePathname();
  const routeExam = examFromPathname(pathname);
  const exam = useActiveExam();
  const onHome = pathname === "/";
  const pricingHref = onHome ? null : examPricingHref(exam);

  useEffect(() => {
    if (routeExam) saveActiveExam(routeExam);
  }, [routeExam]);

  return (
    <>
      {!onHome && (
        <Link
          href={EXAM_LIST_HREF}
          className="pressable inline-flex h-11 min-w-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl bg-[var(--highlight-bg)] px-1.5 text-[11px] leading-tight font-bold whitespace-nowrap sm:min-h-11 sm:flex-row sm:gap-1 sm:px-2.5 sm:text-xs text-[var(--highlight-text)]"
        >
          <ArrowLeftRight className="size-4 shrink-0" aria-hidden />
          {labels(exam ? "switch" : "choose")}
        </Link>
      )}
      <nav aria-label={t("main")} className="hidden items-center md:flex">
        {onHome ? (
          <NavLink href={EXAM_LIST_HREF} label={t("exams")} icon="exams" variant="top" />
        ) : (
          exam && (
            <NavLink
              href={examHomeHref(exam)}
              label={examsT(exam)}
              icon="exams"
              variant="top"
              excludePrefixes={[examMistakesHref(exam), examStatsHref(exam)]}
            />
          )
        )}
        <NavLink href={TODAY_HREF} label={t("todayTen")} icon="today" variant="top" />
        <NavLink href={mistakesEntryHref(exam)} label={t("mistakes")} icon="mistakes" variant="top" />
        {!onHome && exam && <NavLink href={examStatsHref(exam)} label={t("stats")} icon="stats" variant="top" />}
        {pricingHref && <NavLink href={pricingHref} label={t("pricing")} icon="pricing" variant="top" />}
      </nav>
      {pricingHref && (
        <Link
          href={pricingHref}
          className="pressable inline-flex h-11 min-w-11 shrink-0 flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] leading-tight font-semibold whitespace-nowrap text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] sm:min-h-11 sm:flex-row sm:gap-1 sm:px-2 sm:text-xs md:hidden"
        >
          <Crown className="size-4 shrink-0" aria-hidden />
          {t("pricing")}
        </Link>
      )}
    </>
  );
}
