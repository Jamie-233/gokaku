"use client";

import { ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Fragment, useState, type ReactNode } from "react";
import { ExampleList } from "@/components/study/ExampleList";
import { LevelBadge, TermDialog } from "@/components/study/TermDialog";
import { TermText } from "@/components/study/TermText";
import { LANGUAGES } from "@/i18n/languages";
import type { AnswerResult } from "@/practice/session";
import type { AnswerTerms } from "@/study/answerTerms";

const EXAMPLES_SHOWN = 2;

type AnswerNotesProps = {
  result: Pick<AnswerResult, "choice" | "explanation" | "explanationLanguage" | "optionNotes">;
  terms: AnswerTerms | null;
  markers: readonly string[];
  questionLanguage: string;
  children?: ReactNode;
};

export function AnswerNotes({ result, terms, markers, questionLanguage, children }: AnswerNotesProps) {
  const t = useTranslations("practice");
  const study = useTranslations("study");
  const locale = useLocale();
  const [openId, setOpenId] = useState<string | null>(null);
  const entries = terms?.entries ?? [];
  const tested = entries.filter((entry) => terms?.focus.includes(entry.id) && entry.examples.length > 0);
  const opened = entries.find((entry) => entry.id === openId);
  const notes = Object.entries(result.optionNotes ?? {}).sort(([a], [b]) => Number(a) - Number(b));
  const linked = (text: string) => (
    <TermText text={text} language={result.explanationLanguage} termLanguage={questionLanguage} terms={entries} onOpen={setOpenId} />
  );

  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl bg-[var(--sheet-correct)] px-4 py-3 text-[15px] leading-relaxed text-[var(--text-primary)]">
        {result.explanationLanguage !== locale && (
          <span className="mb-1 block text-xs font-semibold text-[var(--text-muted)]">
            {t("explanationIn", { language: LANGUAGES[result.explanationLanguage].nativeName })}
          </span>
        )}
        {linked(result.explanation)}
        {children}
      </div>
      {tested.map((term) => (
        <section key={term.id} aria-label={`${study("examplesLabel")} ${term.title}`} className="flex flex-col gap-2">
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setOpenId(term.id)}
            className="pressable -mx-2 flex min-h-11 items-center gap-2 rounded-xl px-2 py-1 text-start hover:bg-[var(--surface-subtle)]"
          >
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-extrabold">{study("examplesLabel")}</span>
                <span lang={questionLanguage} className="text-lg leading-tight font-extrabold">
                  {term.title}
                </span>
                <LevelBadge level={term.level} />
              </span>
              <span className="mt-0.5 block text-sm text-[var(--text-secondary)]">{term.meaning}</span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-0.5 text-sm font-bold text-[var(--text-secondary)]">
              {study("termDetails")}
              <ChevronRight className="size-4" aria-hidden />
            </span>
          </button>
          <ExampleList examples={term.examples.slice(0, Math.max(1, Math.floor(EXAMPLES_SHOWN / tested.length)))} lang={questionLanguage} />
        </section>
      ))}
      {notes.length > 0 && (
        <div className="rounded-2xl border border-[var(--border-subtle)] px-4 py-3">
          <p className="text-sm font-extrabold">{t("otherOptions")}</p>
          <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 text-sm leading-relaxed">
            {notes.map(([number, note]) => (
              <Fragment key={number}>
                <dt className={`font-extrabold ${Number(number) === result.choice ? "text-[var(--text-danger)]" : "text-[var(--text-secondary)]"}`}>
                  {markers[Number(number) - 1]}
                </dt>
                <dd lang={LANGUAGES[result.explanationLanguage].hreflang}>{linked(note)}</dd>
              </Fragment>
            ))}
          </dl>
        </div>
      )}
      {opened && <TermDialog key={opened.id} term={opened} lang={questionLanguage} onClose={() => setOpenId(null)} />}
    </div>
  );
}
