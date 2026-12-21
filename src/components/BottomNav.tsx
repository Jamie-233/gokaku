"use client";

import { useTranslations } from "next-intl";
import { useActiveExam } from "@/practice/useActiveExam";
import { usePathname } from "@/i18n/navigation";
import {
  examHomeHref,
  examMistakesHref,
  examStatsHref,
} from "@/practice/examContext";
import { NavLink } from "./NavLink";

const FOCUS_ROUTES = [/\/practice\//, /\/mock\//, /\/mistakes\/review$/];

export function BottomNav() {
  const t = useTranslations("nav");
  const examsT = useTranslations("play.exams");
  const pathname = usePathname();
  const labels = useTranslations("examNavigation");
  const activeExam = useActiveExam();
  if (FOCUS_ROUTES.some((pattern) => pattern.test(pathname))) return null;

  return (
    <nav
      aria-label={t("main")}
      className="fixed inset-x-0 bottom-0 z-40 border-t-[length:var(--card-border-width)] border-[var(--border-nav)] bg-[var(--surface-nav)] pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
    >
      <div className="mx-auto flex max-w-md items-center justify-around gap-1 px-2 py-1.5">
        <NavLink href="/" label={t("home")} icon="home" variant="bottom" />
        {activeExam ? (
          <>
            <NavLink
              href={examHomeHref(activeExam)}
              label={examsT(activeExam)}
              icon="levels"
              variant="bottom"
              excludePrefixes={[examMistakesHref(activeExam), examStatsHref(activeExam)]}
            />
            <NavLink href={examMistakesHref(activeExam)} label={t("mistakes")} icon="mistakes" variant="bottom" />
            <NavLink href={examStatsHref(activeExam)} label={t("stats")} icon="stats" variant="bottom" />
          </>
        ) : (
          <NavLink href="/#exams" label={labels("choose")} icon="levels" variant="bottom" />
        )}
        <NavLink href="/account" label={t("account")} icon="account" variant="bottom" />
      </div>
    </nav>
  );
}
