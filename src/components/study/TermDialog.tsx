"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef } from "react";
import type { TermDetail } from "@/study/answerTerms";
import { ExampleList } from "./ExampleList";
import { SpeakButton } from "./SpeakButton";

export function LevelBadge({ level }: { level: string }) {
  if (level === "all") return null;
  return (
    <span className="shrink-0 rounded-full border border-[var(--border-strong)] bg-[var(--highlight-bg)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--highlight-text)]">
      {level.toUpperCase()}
    </span>
  );
}

export function TermDialog({ term, lang, onClose }: { term: TermDetail; lang: string; onClose: () => void }) {
  const t = useTranslations("study");
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  const label = "text-xs font-extrabold tracking-wide text-[var(--text-muted)]";
  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="mx-0 mt-auto mb-0 max-h-[85dvh] w-full max-w-none animate-sheet flex-col overflow-hidden rounded-t-3xl border-[length:var(--card-border-width)] border-b-0 border-[var(--border-strong)] bg-[var(--surface-card)] p-0 text-[var(--text-primary)] backdrop:bg-black/50 open:flex md:m-auto md:max-w-lg md:rounded-3xl md:border-b-[length:var(--card-border-width)]"
    >
      <div className="flex items-start gap-3 px-5 pt-5 pb-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={titleId} lang={lang} className="text-2xl font-extrabold">
              {term.title}
            </h2>
            <LevelBadge level={term.level} />
          </div>
          {term.reading && (
            <p lang={lang} className="mt-0.5 text-sm font-semibold text-[var(--text-secondary)]">
              {term.reading}
            </p>
          )}
        </div>
        {term.kind === "word" && (
          <SpeakButton audioId={term.audioId} fallbackText={term.reading ?? term.title} label={t("listenWord")} lang={lang} />
        )}
        <button
          type="button"
          autoFocus
          onClick={() => dialog.current?.close()}
          aria-label={t("closeTerm")}
          title={t("closeTerm")}
          className="pressable -me-2 grid size-11 shrink-0 place-items-center rounded-full text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
        >
          <X className="size-5" aria-hidden />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
        <p className="text-lg leading-snug font-bold">{term.meaning}</p>
        {term.form && (
          <div>
            <p className={label}>{t(term.kind === "grammar" ? "connectionLabel" : "syntaxLabel")}</p>
            <p lang={lang} className="mt-1 text-[15px] leading-relaxed">
              {term.form}
            </p>
          </div>
        )}
        {term.usage && (
          <div>
            <p className={label}>{t("usageLabel")}</p>
            <p className="mt-1 text-[15px] leading-relaxed whitespace-pre-line">{term.usage}</p>
          </div>
        )}
        {term.examples.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className={label}>{t("examplesLabel")}</p>
            <ExampleList examples={term.examples} lang={lang} />
          </div>
        )}
      </div>
    </dialog>
  );
}
