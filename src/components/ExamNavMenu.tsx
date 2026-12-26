"use client";

import { ArrowLeftRight, BarChart3, ChevronDown, Crown } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ExamId } from "@/domain/exams";
import { Link, usePathname } from "@/i18n/navigation";
import { EXAM_LIST_HREF, examHomeHref, examMistakesHref, examStatsHref } from "@/practice/examContext";
import { ExamsIcon, isNavPathActive } from "./NavLink";
import { moveMenuFocus, useNavPopover } from "./useNavPopover";

const MENU_LINK =
  "flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm font-semibold whitespace-nowrap text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] aria-[current=page]:bg-[var(--highlight-bg)] aria-[current=page]:text-[var(--highlight-text)]";

export function ExamNavMenu({ exam, pricingHref }: { exam: ExamId; pricingHref: string | null }) {
  const t = useTranslations("nav");
  const labels = useTranslations("examNavigation");
  const examsT = useTranslations("play.exams");
  const pathname = usePathname();
  const { popoverRef, open, close, onTriggerKeyDown } = useNavPopover(pathname);

  const examHomeCurrent = isNavPathActive(pathname, examHomeHref(exam), [examMistakesHref(exam), examStatsHref(exam)])
    ? "page"
    : undefined;
  const statsCurrent = isNavPathActive(pathname, examStatsHref(exam)) ? "page" : undefined;
  const pricingCurrent = pricingHref && isNavPathActive(pathname, pricingHref.split("?")[0]) ? "page" : undefined;
  const triggerActive = Boolean(examHomeCurrent || statsCurrent || pricingCurrent);

  return (
    <>
      <button
        type="button"
        popoverTarget="exam-menu"
        aria-controls="exam-menu"
        aria-expanded={open}
        aria-haspopup="true"
        data-active={triggerActive ? "true" : undefined}
        onKeyDown={onTriggerKeyDown}
        className={`pressable inline-flex h-11 min-w-11 shrink-0 [anchor-name:--exam-menu] items-center justify-center gap-1 rounded-xl px-2 text-xs font-bold whitespace-nowrap sm:gap-1.5 sm:px-2.5 sm:text-sm ${
          triggerActive
            ? "bg-[var(--highlight-bg)] text-[var(--highlight-text)]"
            : "bg-[var(--surface-subtle)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
        }`}
      >
        <ExamsIcon className="size-[18px] shrink-0 sm:size-[19px]" aria-hidden />
        {examsT(exam)}
        <ChevronDown
          className={`size-3.5 shrink-0 opacity-75 transition-transform duration-150 sm:size-4 ${open ? "rotate-180" : ""}`}
          aria-hidden
        />
      </button>
      <div
        ref={popoverRef}
        id="exam-menu"
        popover="auto"
        onKeyDown={moveMenuFocus}
        className="card fixed inset-auto z-50 m-0 top-16 right-[max(4.25rem,calc((100vw-64rem)/2+4.25rem))] min-w-52 max-w-[calc(100vw-1.5rem)] p-1.5 supports-[anchor-name:--a]:[position-anchor:--exam-menu] supports-[anchor-name:--a]:top-[calc(anchor(bottom)+0.5rem)] supports-[anchor-name:--a]:right-[anchor(right)] md:supports-[anchor-name:--a]:right-auto md:supports-[anchor-name:--a]:left-[anchor(left)]"
      >
        <ul className="flex flex-col gap-0.5">
          <li>
            <Link href={examHomeHref(exam)} aria-current={examHomeCurrent} onClick={close} className={MENU_LINK}>
              <ExamsIcon className="size-[18px] shrink-0" aria-hidden />
              {examsT(exam)}
            </Link>
          </li>
          <li>
            <Link href={examStatsHref(exam)} aria-current={statsCurrent} onClick={close} className={MENU_LINK}>
              <BarChart3 className="size-[18px] shrink-0" aria-hidden />
              {t("stats")}
            </Link>
          </li>
          {pricingHref && (
            <li>
              <Link href={pricingHref} aria-current={pricingCurrent} onClick={close} className={MENU_LINK}>
                <Crown className="size-[18px] shrink-0" aria-hidden />
                {t("pricing")}
              </Link>
            </li>
          )}
          <li className="mt-1 border-t border-[var(--border-subtle)] pt-1">
            <Link href={EXAM_LIST_HREF} onClick={close} className={MENU_LINK}>
              <ArrowLeftRight className="size-[18px] shrink-0" aria-hidden />
              {labels("switch")}
            </Link>
          </li>
        </ul>
      </div>
    </>
  );
}
