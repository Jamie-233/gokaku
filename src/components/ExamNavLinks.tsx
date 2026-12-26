"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { usePathname } from "@/i18n/navigation";
import {
  EXAM_LIST_HREF,
  TODAY_HREF,
  examFromPathname,
  examPricingHref,
  mistakesEntryHref,
  saveActiveExam,
} from "@/practice/examContext";
import { useActiveExam } from "@/practice/useActiveExam";
import { ExamNavMenu } from "./ExamNavMenu";
import { NavLink } from "./NavLink";

export function ExamNavLinks() {
  const t = useTranslations("nav");
  const labels = useTranslations("examNavigation");
  const pathname = usePathname();
  const routeExam = examFromPathname(pathname);
  const exam = useActiveExam();
  const onHome = pathname === "/";
  const pricingHref = onHome ? null : examPricingHref(exam);
  const showExamMenu = !onHome && exam !== null;

  useEffect(() => {
    if (routeExam) saveActiveExam(routeExam);
  }, [routeExam]);

  return (
    <>
      {showExamMenu && <ExamNavMenu exam={exam} pricingHref={pricingHref} />}
      <nav aria-label={t("main")} className="hidden items-center md:flex">
        {!showExamMenu && (
          <NavLink href={EXAM_LIST_HREF} label={onHome ? t("exams") : labels("choose")} icon="exams" variant="top" />
        )}
        <NavLink href={TODAY_HREF} label={t("todayTen")} icon="today" variant="top" />
        <NavLink href={mistakesEntryHref(exam)} label={t("mistakes")} icon="mistakes" variant="top" />
      </nav>
    </>
  );
}
