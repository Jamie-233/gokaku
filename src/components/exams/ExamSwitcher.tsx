"use client";

import { Check, ChevronDown } from "lucide-react";
import Image from "next/image";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useSyncExternalStore } from "react";
import { track } from "@/analytics/client";
import { examPickerEntries } from "@/domain/examUi";
import { Link, usePathname } from "@/i18n/navigation";
import { examFromPathname, readRememberedExam, rememberExam, subscribeExamMemory } from "@/practice/examMemory";
import { EXAM_ICONS } from "./examIcons";

export function ExamSwitcher() {
  const t = useTranslations("examPicker");
  const examsT = useTranslations("play.exams");
  const locale = useLocale();
  const pathname = usePathname();
  const routeExam = examFromPathname(pathname);
  const remembered = useSyncExternalStore(subscribeExamMemory, readRememberedExam, () => null);
  const activeExam = routeExam ?? remembered ?? "jlpt";
  const entries = examPickerEntries(locale, {});

  useEffect(() => {
    if (routeExam) rememberExam(routeExam);
  }, [routeExam]);

  const closeMenu = () => {
    const popover = document.getElementById("exam-switcher-menu") as (HTMLElement & { hidePopover?: () => void }) | null;
    popover?.hidePopover?.();
  };

  return (
    <>
      <button
        type="button"
        popoverTarget="exam-switcher-menu"
        aria-label={t("switcherLabel")}
        title={t("switcherLabel")}
        className="pressable inline-flex h-8 shrink-0 [anchor-name:--exam-switcher] items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-2 text-xs font-bold text-[var(--text-primary)] hover:border-[var(--border-strong)] sm:h-9 sm:gap-1.5 sm:px-2.5"
      >
        <Image src={EXAM_ICONS[activeExam]} alt="" aria-hidden unoptimized className="size-4 shrink-0 rounded-sm sm:size-5" />
        <span className="max-w-16 truncate sm:max-w-24">{examsT(activeExam)}</span>
        <ChevronDown className="size-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden />
      </button>
      <div
        id="exam-switcher-menu"
        popover="auto"
        className="card fixed inset-auto m-0 top-16 left-4 min-w-60 p-2 supports-[anchor-name:--a]:[position-anchor:--exam-switcher] supports-[anchor-name:--a]:top-[calc(anchor(bottom)+0.5rem)] supports-[anchor-name:--a]:left-[anchor(left)]"
      >
        <p className="px-2.5 pt-1 pb-2 text-xs font-bold text-[var(--text-muted)]">{t("switcherLabel")}</p>
        <ul className="flex flex-col gap-1">
          {entries.map((entry) => {
            const active = entry.exam === activeExam;
            const badge =
              entry.kind === "live" ? (
                <span className="rounded-md bg-[var(--highlight-bg)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--highlight-text)]">
                  {t("live")}
                </span>
              ) : entry.kind === "preview" ? (
                <span className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-primary)]">
                  {t("preview")}
                </span>
              ) : (
                <span className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                  {t("soon")}
                </span>
              );

            const inner = (
              <>
                <Image
                  src={EXAM_ICONS[entry.exam]}
                  alt=""
                  aria-hidden
                  unoptimized
                  className={`size-8 shrink-0 rounded-lg border border-[var(--border-strong)] ${entry.kind === "soon" ? "grayscale-[40%]" : ""}`}
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-bold text-[var(--text-primary)]">{examsT(entry.exam)}</span>
                    {badge}
                  </span>
                  <span className="block truncate text-xs text-[var(--text-secondary)]">{examsT(`${entry.exam}Sub`)}</span>
                </span>
                {active && <Check className="size-4 shrink-0 text-brand-500" aria-hidden />}
              </>
            );

            if (entry.kind === "soon") {
              return (
                <li key={entry.exam}>
                  <div className="flex items-center gap-2.5 rounded-xl px-2.5 py-2">{inner}</div>
                </li>
              );
            }

            return (
              <li key={entry.exam}>
                <Link
                  href={entry.href}
                  aria-current={active ? "true" : undefined}
                  onClick={() => {
                    rememberExam(entry.exam);
                    track("exam_selected", { exam: entry.exam, kind: entry.kind, source: "nav_switcher" });
                    closeMenu();
                  }}
                  className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 transition-colors hover:bg-[var(--surface-subtle)] aria-[current]:bg-[var(--surface-subtle)]"
                >
                  {inner}
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}
