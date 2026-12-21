"use client";

import { ArrowLeftRight, Crown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { examFromPathname, examHomeHref, examMistakesHref, examPricingHref, examStatsHref, saveActiveExam } from "@/practice/examContext";
import { useActiveExam } from "@/practice/useActiveExam";
import { NavLink } from "./NavLink";

export function ExamNavLinks() {
  const t = useTranslations("nav");
  const labels = useTranslations("examNavigation");
  const examsT = useTranslations("play.exams");
  const pathname = usePathname();
  const routeExam = examFromPathname(pathname);
  const onHome = pathname === "/";
  const exam = useActiveExam();
  const pricingHref = examPricingHref(exam);

  useEffect(() => {
    if (routeExam) saveActiveExam(routeExam);
  }, [routeExam]);

  return (
    <>
      {onHome ? (
        !exam && (
          <nav aria-label={t("main")} className="me-2 hidden items-center gap-6 text-sm font-semibold md:flex">
            <a href="#features" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{labels("features")}</a>
            <a href="#pricing" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{t("pricing")}</a>
            <a href="#faq" className="inline-flex min-h-11 items-center underline-offset-4 hover:underline">{labels("faq")}</a>
          </nav>
        )
      ) : (
        <Link
          href="/#exams"
          className="pressable inline-flex h-10 shrink-0 items-center gap-1 rounded-xl bg-[var(--highlight-bg)] px-2.5 text-xs font-bold text-[var(--highlight-text)] lg:gap-1.5 lg:px-3 lg:text-sm"
        >
          <ArrowLeftRight className="size-4 shrink-0" aria-hidden />
          {labels(exam ? "switch" : "choose")}
        </Link>
      )}
      {exam && (
        <nav aria-label={t("main")} className="hidden items-center gap-1 md:flex">
          <NavLink
            href={examHomeHref(exam)}
            label={examsT(exam)}
            icon="levels"
            variant="top"
            excludePrefixes={[examMistakesHref(exam), examStatsHref(exam)]}
          />
          <NavLink href={examMistakesHref(exam)} label={t("mistakes")} icon="mistakes" variant="top" />
          <NavLink href={examStatsHref(exam)} label={t("stats")} icon="stats" variant="top" />
          {pricingHref && <NavLink href={pricingHref} label={t("pricing")} icon="pricing" variant="top" />}
        </nav>
      )}
      {pricingHref && (
        <Link
          href={pricingHref}
          className="pressable inline-flex h-10 shrink-0 items-center gap-1 rounded-xl px-2 text-xs font-semibold text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] md:hidden"
        >
          <Crown className="size-3.5 shrink-0" aria-hidden />
          {t("pricing")}
        </Link>
      )}
    </>
  );
}
