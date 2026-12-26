"use client";

import { useTranslations } from "next-intl";
import { usePathname } from "@/i18n/navigation";
import { TODAY_HREF, examEntryHref, examMistakesHref, isFocusRoute, mistakesEntryHref } from "@/practice/examContext";
import { DAILY_GOAL } from "@/practice/progress";
import { useActiveExam } from "@/practice/useActiveExam";
import { NavLink, TodayNavLink } from "./NavLink";

export function BottomNav() {
  const t = useTranslations("nav");
  const pathname = usePathname();
  const exam = useActiveExam();
  if (isFocusRoute(pathname)) return null;

  return (
    <nav
      aria-label={t("main")}
      className="fixed inset-x-2.5 bottom-[max(0.625rem,env(safe-area-inset-bottom))] z-40 mx-auto grid h-[66px] max-w-md grid-cols-5 items-center rounded-[24px] border-[length:var(--card-border-width)] border-[var(--border-nav)] bg-[var(--surface-card)] px-2 shadow-[0_10px_30px_-8px_rgba(60,30,20,0.35)] min-[360px]:rounded-[28px] min-[360px]:px-1 md:hidden"
    >
      <NavLink href="/" label={t("home")} icon="home" variant="bottom" />
      <NavLink href={examEntryHref(exam)} label={t("exams")} icon="exams" variant="bottom" excludePrefixes={exam ? [examMistakesHref(exam)] : []} />
      <TodayNavLink href={TODAY_HREF} label={t("today")} count={DAILY_GOAL} />
      <NavLink href={mistakesEntryHref(exam)} label={t("mistakesShort")} icon="mistakes" variant="bottom" />
      <NavLink href="/account" label={t("me")} icon="account" variant="bottom" />
    </nav>
  );
}
