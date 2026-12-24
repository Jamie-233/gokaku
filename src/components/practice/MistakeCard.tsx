"use client";

import { Check, ChevronDown, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId, useState, type ReactNode } from "react";
import { Markup } from "@/components/Markup";
import { QuestionStem } from "@/components/QuestionStem";
import { EXAMS, type ExamId } from "@/domain/exams";
import { LANGUAGES } from "@/i18n/languages";
import type { QuestionSnapshot } from "@/practice/progress";
import { OriginChip } from "./OriginChip";

type MistakeCardProps = {
  exam: ExamId;
  questionId: string;
  questionType: string | null | undefined;
  stem: string;
  choices: readonly string[];
  snapshot: QuestionSnapshot | null;
  learnerChoice: number | null;
  status: ReactNode;
  footer?: ReactNode;
};

type MistakeAnswerProps = Pick<MistakeCardProps, "exam" | "choices" | "snapshot" | "learnerChoice">;

function SavedText({ label, text, lang }: { label: string; text: string; lang: string }) {
  return (
    <details className="group rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-3">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-sm font-bold text-[var(--text-secondary)]">
        {label}
        <ChevronDown className="size-4 shrink-0 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <Markup text={text} lang={lang} className="block pb-3 text-base leading-relaxed" />
    </details>
  );
}

export function MistakeAnswer({ exam, choices, snapshot, learnerChoice }: MistakeAnswerProps) {
  const t = useTranslations("mistakes");
  const practiceT = useTranslations("practice");
  const locale = useLocale();
  const { questionLanguage, choiceMarkers } = EXAMS[exam];
  const shownChoices = choices.some((choice) => choice !== "") ? choices : [];
  const explanationLanguage = snapshot?.explanationLanguage ?? locale;

  return (
    <div className="flex flex-col gap-3">
      {snapshot?.passage && (
        <SavedText
          label={snapshot.imageId ? practiceT("scene.show") : practiceT("passage")}
          text={snapshot.passage}
          lang={questionLanguage}
        />
      )}
      {snapshot?.transcript && <SavedText label={practiceT("transcript")} text={snapshot.transcript} lang={questionLanguage} />}
      <ol className="flex flex-col gap-2">
        {shownChoices.map((choice, index) => {
          const number = index + 1;
          const isAnswer = snapshot?.answer === number;
          const isMiss = !isAnswer && learnerChoice === number;
          return (
            <li
              key={number}
              className={`flex items-start gap-3 rounded-xl border px-3 py-2.5 ${
                isAnswer
                  ? "border-success-500 bg-[var(--sheet-correct)]"
                  : isMiss
                    ? "border-danger-500 bg-[var(--sheet-miss)]"
                    : "border-[var(--border-subtle)]"
              }`}
            >
              <span className="shrink-0 text-base leading-relaxed font-extrabold tabular-nums text-[var(--text-secondary)]">
                {choiceMarkers[index]}
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Markup text={choice} lang={questionLanguage} className="text-base leading-relaxed" />
                {(isAnswer || isMiss) && (
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-bold ${
                      isAnswer ? "text-[var(--text-primary)]" : "text-[var(--text-danger)]"
                    }`}
                  >
                    {isAnswer ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : <X className="size-3.5" strokeWidth={3} aria-hidden />}
                    {isAnswer ? t("correctAnswer") : practiceT("yourAnswer")}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      {snapshot?.explanation ? (
        <div className="rounded-xl bg-[var(--surface-subtle)] px-3 py-2.5 text-[15px] leading-relaxed">
          {explanationLanguage !== locale && (
            <span className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
              {practiceT("explanationIn", { language: LANGUAGES[explanationLanguage].nativeName })}
            </span>
          )}
          <Markup text={snapshot.explanation} lang={explanationLanguage} />
        </div>
      ) : (
        <p className="text-sm text-[var(--text-secondary)]">{t("notSaved")}</p>
      )}
    </div>
  );
}

export function MistakeCard({ status, footer, stem, questionId, questionType, ...answer }: MistakeCardProps) {
  const t = useTranslations("mistakes");
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <li className="card flex flex-col gap-3 p-4">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className="-m-4 flex min-h-14 flex-col gap-3 rounded-[inherit] p-4 text-start outline-none focus-visible:ring-2 focus-visible:ring-brand-400 focus-visible:ring-inset"
      >
        <span className="flex w-full items-center gap-2 text-xs font-semibold">
          <OriginChip questionId={questionId} />
          {status}
        </span>
        <QuestionStem
          stem={stem}
          questionType={questionType}
          lang={EXAMS[answer.exam].questionLanguage}
          className={`text-lg ${open ? "" : "line-clamp-2"}`}
        />
        <span className="inline-flex items-center gap-1 text-sm font-bold text-[var(--text-secondary)]">
          {open ? t("hideAnswer") : t("showAnswer")}
          <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
        </span>
      </button>
      {open && (
        <div id={panelId} className="mt-1">
          <MistakeAnswer {...answer} />
        </div>
      )}
      {footer}
    </li>
  );
}
