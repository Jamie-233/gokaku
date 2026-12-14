"use client";

import { Check, ChevronRight } from "lucide-react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { track } from "@/analytics/client";
import type { ExamPickerEntry } from "@/domain/examUi";
import { parseExamId, type ExamId } from "@/domain/exams";
import { Link } from "@/i18n/navigation";
import { EXAM_ICONS } from "./examIcons";

const EXAM_KEY = "gokaku:exam:v1";
const CHANGE_EVENT = "gokaku:exam-change";

function subscribe(onChange: () => void): () => void {
  const handleStorage = (event: StorageEvent) => {
    if (event.key === EXAM_KEY) onChange();
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(CHANGE_EVENT, onChange);
  };
}

function readRememberedExam(): ExamId | null {
  return parseExamId(window.localStorage.getItem(EXAM_KEY) ?? "");
}

function rememberExam(exam: ExamId) {
  window.localStorage.setItem(EXAM_KEY, exam);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function ExamPicker({ entries }: { entries: ExamPickerEntry[] }) {
  const t = useTranslations("examPicker");
  const remembered = useSyncExternalStore(subscribe, readRememberedExam, () => null);
  return (
    <section aria-labelledby="exam-picker-title" className="flex flex-col gap-2.5">
      <h2 id="exam-picker-title" className="text-base font-extrabold tracking-tight sm:text-lg">
        {t("title")}
      </h2>
      <ul className="grid gap-2.5 sm:grid-cols-2">
        {entries.map((entry) => (
          <li key={entry.exam}>
            <ExamCard entry={entry} selected={entry.exam === remembered} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ExamCard({ entry, selected }: { entry: ExamPickerEntry; selected: boolean }) {
  const t = useTranslations("examPicker");
  const examsT = useTranslations("play.exams");
  const body = (
    <>
      <Image
        src={EXAM_ICONS[entry.exam]}
        alt=""
        aria-hidden
        unoptimized
        className={`size-10 shrink-0 rounded-xl border-2 border-[var(--border-strong)] sm:size-12 ${entry.kind === "soon" ? "grayscale-[40%]" : ""}`}
      />
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="font-[family-name:var(--font-heading)] text-sm font-extrabold text-[var(--text-primary)] sm:text-base">
            {examsT(entry.exam)}
          </span>
          {entry.kind === "live" ? (
            <span className="rounded-md bg-[var(--highlight-bg)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--highlight-text)]">
              {t("live")}
            </span>
          ) : (
            <span className="rounded-md border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--text-secondary)]">
              {t("soon")}
            </span>
          )}
        </span>
        <span className="block text-xs text-[var(--text-secondary)]">{examsT(`${entry.exam}Sub`)}</span>
        <span className="mt-0.5 block text-xs font-semibold text-[var(--text-secondary)]">
          {entry.kind !== "live"
            ? t(`format.${entry.exam}`)
            : entry.questionCount === null
              ? t("sellingPoint")
              : t("questionCount", { count: entry.questionCount })}
        </span>
        {entry.kind === "preview" && (
          <span className="mt-0.5 block text-xs font-bold text-[var(--text-primary)] underline decoration-brand-500 decoration-2 underline-offset-4">
            {t("previewCta")}
          </span>
        )}
      </span>
    </>
  );

  if (entry.kind === "soon") {
    return <div className="card flex h-full items-center gap-3 border-dashed p-3 shadow-none">{body}</div>;
  }

  return (
    <Link
      href={entry.href}
      aria-current={selected ? "true" : undefined}
      onClick={() => {
        rememberExam(entry.exam);
        track("exam_selected", { exam: entry.exam, kind: entry.kind, source: "home_picker" });
      }}
      className={`card pressable group flex h-full items-center gap-3 p-3 hover:bg-[var(--surface-subtle)] ${selected ? "ring-2 ring-brand-500" : ""}`}
    >
      {body}
      {selected ? (
        <span className="shrink-0 text-brand-500">
          <Check className="size-5" aria-hidden />
          <span className="sr-only">{t("selected")}</span>
        </span>
      ) : (
        <ChevronRight
          className="size-5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5"
          aria-hidden
        />
      )}
    </Link>
  );
}
